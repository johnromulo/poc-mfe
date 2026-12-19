// @poc/remote-runtime/client
// Motor client-side: expõe o shared scope do host e carrega bundles remotos com SRI.
import type { ComponentType } from "react";
import type { Artifact, HydrateMode } from "./manifest.js";

export type { Artifact, HydrateMode } from "./manifest.js";

/** export default de um bundle remoto */
export type RemoteModuleComponent = ComponentType<Record<string, unknown>>;

type Loaded = Promise<RemoteModuleComponent> & { status?: "fulfilled" | "rejected"; value?: unknown; reason?: unknown };

declare global {
  // eslint-disable-next-line no-var
  var __MFE_SHARED__: Readonly<Record<string, unknown>> | undefined;
}

/** Publica os módulos compartilhados (React do host) para os bundles remotos. */
export function provideSharedScope(mods: Record<string, unknown>) {
  globalThis.__MFE_SHARED__ = Object.freeze({ ...(globalThis.__MFE_SHARED__ ?? {}), ...mods });
}

/** chave = integrity */
const cache = new Map<string, Loaded>();

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

async function sri384(text: string) {
  const digest = await crypto.subtle.digest("SHA-384", new TextEncoder().encode(text));
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return "sha384-" + btoa(bin);
}

async function fetchText(url: string): Promise<string> {
  if (!isBrowser) {
    // SSR: node:http direto (não o fetch modificado pelo framework). getBuiltinModule
    // não é analisado por bundlers — este arquivo pode ser empacotado pelo Next no SSR.
    const u = new URL(url);
    const lib = u.protocol === "https:" ? process.getBuiltinModule("node:https") : process.getBuiltinModule("node:http");
    return new Promise<string>((resolve, reject) => {
      lib
        .get(u, { signal: AbortSignal.timeout(3000) }, (res) => {
          if (res.statusCode !== 200) return reject(new Error(`[remote] HTTP ${res.statusCode} em ${url}`));
          res.setEncoding("utf8");
          let body = "";
          res.on("data", (c: string) => (body += c));
          res.on("end", () => resolve(body));
          res.on("error", reject);
        })
        .on("error", reject);
    });
  }
  const res = await fetch(url, {
    mode: "cors",
    // "same-origin" casa com <link rel=preload crossorigin="anonymous"> → reaproveita o preload
    // (para outra origem é equivalente a não enviar cookies)
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error(`[remote] HTTP ${res.status} em ${url}`);
  return res.text();
}

async function importCode(code: string): Promise<{ default: unknown }> {
  if (isBrowser) {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      return await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // Node (SSR do host): sem Blob URL → data: URL. Mesmo artefato, mesmo hash.
  const url = "data:text/javascript;base64," + Buffer.from(code).toString("base64");
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
}

/**
 * Baixa o módulo do componente, confere o hash SRI (antes de executar qualquer coisa),
 * importa e devolve o export default. Funciona no browser E no SSR do Node.
 * Dedupe por integrity: N instâncias do mesmo componente = 1 download.
 * A promise é estável por artefato → segura para usar com React.use().
 */
export function loadClientComponent(artifact: Artifact, { allowedOrigins }: { allowedOrigins: string[] }): Promise<RemoteModuleComponent> {
  if (!cache.has(artifact.integrity)) {
    const p: Loaded = (async () => {
      const { origin } = new URL(artifact.url);
      if (!allowedOrigins.includes(origin)) throw new Error(`[remote] origem não permitida: ${origin}`);
      const code = await fetchText(artifact.url);
      if ((await sri384(code)) !== artifact.integrity) {
        throw new Error(`[remote] integridade inválida em ${artifact.url}`);
      }
      const mod = await importCode(code);
      return mod.default as RemoteModuleComponent;
    })();
    p.catch(() => cache.delete(artifact.integrity));
    // marca status síncrono → React.use() não suspende de novo se já resolveu
    p.then(
      (v) => Object.assign(p, { status: "fulfilled", value: v }),
      (e) => Object.assign(p, { status: "rejected", reason: e }),
    );
    cache.set(artifact.integrity, p);
  }
  return cache.get(artifact.integrity)!;
}

/** Agenda a hidratação conforme a estratégia declarada no manifesto. */
export function scheduleHydration(el: Element, mode: Exclude<HydrateMode, false>, run: () => void): () => void {
  if (mode === "eager") return run(), () => {};
  if (mode === "idle") {
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(run, { timeout: 2000 }); // garante hidratação mesmo com main thread ocupada
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(run, 200);
    return () => clearTimeout(t);
  }
  // "visible"
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      run();
    }
  }, { rootMargin: "200px" });
  io.observe(el);
  return () => io.disconnect();
}

// ---------- componente remoto dentro de outro (<Remote>) ----------

/** Quanto aninhamento é aceito (A dentro de B dentro de C...). */
export const MAX_NESTING = 5;

/** O que o app precisa saber de um filho para desenhá-lo e hidratá-lo (versão escolhida pelo app). */
export interface NestedDescriptor {
  name: string;
  /** time dono do filho */
  owner?: string;
  version: string;
  latest: string;
  origin: string;
  /** bundle do browser do filho (null se ele não tem JS: só pode ficar em pai que não hidrata) */
  artifact: Artifact | null;
}

/**
 * Por que um <Remote> não pode renderizar o filho (null = pode). Mesma regra no servidor e no
 * browser, para o HTML do SSR e a hidratação concordarem.
 */
export function nestedBlockReason(name: string, chain: readonly string[], known: boolean): string | null {
  if (chain.includes(name)) return `ciclo: ${[...chain, name].join(" → ")}`;
  if (chain.length >= MAX_NESTING) return `aninhamento acima de ${MAX_NESTING}`;
  if (!known) return `não declarado em uses de ${chain[chain.length - 1] ?? "?"}`;
  return null;
}

/** Atributos da fronteira de um filho (lidos pelo Raio-X); iguais no SSR e na hidratação. */
export function nestedBoundaryProps(name: string, parent: string | undefined, d: NestedDescriptor | undefined, blocked: string | null) {
  return {
    className: "rt-boundary",
    "data-remote-name": name,
    "data-remote-owner": d?.owner,
    "data-remote-version": d?.version,
    "data-remote-latest": d?.latest,
    "data-remote-kind": "aninhado",
    "data-remote-hydrate": "com o pai",
    "data-remote-origin": d?.origin,
    "data-remote-parent": parent,
    "data-remote-status": blocked ? `${blocked} → fallback` : "ssr",
  } as const;
}
