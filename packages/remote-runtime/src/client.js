// @poc/remote-runtime/client
// Motor client-side: expõe o shared scope do host e carrega bundles remotos com SRI.

/** Publica os módulos compartilhados (React do host) para os bundles remotos. */
export function provideSharedScope(mods) {
  globalThis.__MFE_SHARED__ = Object.freeze({ ...(globalThis.__MFE_SHARED__ ?? {}), ...mods });
}

/** @type {Map<string, Promise<any>>} chave = integrity */
const cache = new Map();

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

async function sri384(text) {
  const digest = await crypto.subtle.digest("SHA-384", new TextEncoder().encode(text));
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return "sha384-" + btoa(bin);
}

async function fetchText(url) {
  if (!isBrowser) {
    // SSR: node:http direto (não o fetch modificado pelo framework). getBuiltinModule
    // não é analisado por bundlers — este arquivo pode ser empacotado pelo Next no SSR.
    const u = new URL(url);
    const lib = process.getBuiltinModule(u.protocol === "https:" ? "node:https" : "node:http");
    return new Promise((resolve, reject) => {
      lib
        .get(u, { signal: AbortSignal.timeout(3000) }, (res) => {
          if (res.statusCode !== 200) return reject(new Error(`[remote] HTTP ${res.statusCode} em ${url}`));
          res.setEncoding("utf8");
          let body = "";
          res.on("data", (c) => (body += c));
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

async function importCode(code) {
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
export function loadClientComponent(artifact, { allowedOrigins }) {
  if (!cache.has(artifact.integrity)) {
    const p = (async () => {
      const { origin } = new URL(artifact.url);
      if (!allowedOrigins.includes(origin)) throw new Error(`[remote] origem não permitida: ${origin}`);
      const code = await fetchText(artifact.url);
      if ((await sri384(code)) !== artifact.integrity) {
        throw new Error(`[remote] integridade inválida em ${artifact.url}`);
      }
      const mod = await importCode(code);
      return mod.default;
    })();
    p.catch(() => cache.delete(artifact.integrity));
    // marca status síncrono → React.use() não suspende de novo se já resolveu
    p.then(
      (v) => Object.assign(p, { status: "fulfilled", value: v }),
      (e) => Object.assign(p, { status: "rejected", reason: e }),
    );
    cache.set(artifact.integrity, p);
  }
  return cache.get(artifact.integrity);
}

/** Agenda a hidratação conforme a estratégia declarada no manifesto. */
export function scheduleHydration(el, mode, run) {
  if (mode === "eager") return run(), () => {};
  if (mode === "idle") {
    const ric = globalThis.requestIdleCallback ?? ((cb) => setTimeout(cb, 200));
    const cic = globalThis.cancelIdleCallback ?? clearTimeout;
    const id = ric(run, { timeout: 2000 }); // garante hidratação mesmo com main thread ocupada
    return () => cic(id);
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
