// @poc/remote-runtime/server
// Motor server-side: busca o manifesto assinado, valida, escolhe a versão de cada componente
// conforme a política do host, baixa o bundle, confere SRI, avalia num vm isolado (require
// allowlist) e renderiza HTML. Também consome componentes RSC do registry (Flight).
import vm from "node:vm";
import { createHash, createPublicKey, verify, type KeyObject } from "node:crypto";
import type { ComponentType, ReactNode } from "react";
import { flightClient, registerClientModule } from "./flight.js";
import { nestedBlockReason, nestedBoundaryProps, type NestedDescriptor } from "./client.js";
import { request } from "./http.js";
import {
  findCycle,
  latestOf,
  satisfies,
  sortVersionsDesc,
  type Artifact,
  type ComponentPreview,
  type DataRequirement,
  type HydrateMode,
  type Manifest,
  type RemoteKind,
  type SignedManifest,
  type VersionEntry,
} from "./manifest.js";
import {
  LATEST,
  assertPolicy,
  assertSettings,
  type HostSettings,
  resolveVersion,
  type Resolution,
  type VersionConfig,
  type VersionPolicy,
  type VersionStore,
} from "./versions.js";

export * from "./manifest.js";
export * from "./versions.js";
export type { NestedDescriptor } from "./client.js";

// React/ReactDOM via require nativo (process.getBuiltinModule não é analisado por bundlers).
// Assim o Next não tenta empacotar react-dom/server na camada RSC e o componente remoto +
// renderToString usam a MESMA instância de React.
const { createRequire } = process.getBuiltinModule("node:module");
const req = createRequire(import.meta.url);
const React = req("react") as typeof import("react");
const JSXRuntime = req("react/jsx-runtime") as unknown;
const { renderToString } = req("react-dom/server") as typeof import("react-dom/server");

const sri = (buf: Buffer) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const major = (v: string) => Number(String(v).replace(/^[^\d]*/, "").split(".")[0]);

export class RemoteError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`[remote:${code}] ${message}`);
    this.code = code;
  }
}

export interface RemoteRegistryOptions {
  /** origem do registry (ex.: http://localhost:4001) */
  registryUrl: string;
  /** chave pública Ed25519 do registry (SPKI DER em base64) */
  publicKey: string;
  /** origens de onde artefatos podem vir */
  allowedOrigins?: string[];
  /** janela "fresh" do manifesto (depois: stale-while-revalidate) */
  manifestTtlMs?: number;
  timeoutMs?: number;
  /** tamanho do cache de módulos compilados */
  maxModules?: number;
  /**
   * Componente "use client" do HOST que materializa uma referência de cliente remota
   * (recebe { remote, props }). Necessário para RSC remoto.
   */
  clientComponent?: ComponentType<{ remote: ClientDescriptor; props: Record<string, unknown> }>;
  /** tempo máximo de um stream RSC */
  streamTimeoutMs?: number;
  /** onde este host guarda a versão escolhida de cada componente; sem store, sempre a mais recente */
  versions?: VersionStore;
  /** política de quem ainda não foi configurado (padrão: sempre a mais recente) */
  defaultPolicy?: VersionPolicy;
}

/** Renderizar uma versão específica (prévia), ignorando a escolha do host. */
export interface VersionOverride {
  version?: string;
}

export interface RenderResult {
  /** time dono do componente */
  owner?: string;
  /** filhos (<Remote>) na versão escolhida pelo app: o browser os baixa antes de hidratar */
  nested: NestedDescriptor[];
  name: string;
  version: string;
  latest: string;
  html: string;
  hydrate: HydrateMode;
  client: Artifact | null;
  /** host:porta de onde o bundle veio (mostrado no Raio-X) */
  origin: string;
  renderMs: number;
}

export interface ClientDescriptor {
  owner?: string;
  /** filhos (<Remote>) do componente, na versão escolhida pelo app */
  nested?: NestedDescriptor[];
  name: string;
  version: string;
  artifact: Artifact;
  origin: string;
  allowedOrigins: string[];
}

export interface RscResult {
  owner?: string;
  tree: ReactNode;
  version: string;
  latest: string;
  origin: string;
}

/** Linha da tela de versões: o que o host usa de cada componente e o que existe no registry. */
export interface InventoryItem {
  name: string;
  /** time dono */
  owner: string | null;
  /** eventos de página da versão em uso */
  events: { emits: string[]; listens: string[] };
  kind: RemoteKind;
  used: boolean;
  version: string;
  latest: string;
  policy: VersionPolicy;
  /** quando a política foi alterada pela última vez (epoch ms) */
  updatedAt: number | null;
  divergent: boolean;
  pinMissing: boolean;
  /** props de exemplo para a prévia (declaradas pelo time do componente) */
  preview: ComponentPreview | null;
  /** regra de outros componentes embutida na versão em uso (nome → versão) */
  embeds: Record<string, string>;
  /** filhos declarados: faixa pedida, versão que o app usa e se a faixa é atendida */
  uses: Array<{ name: string; range: string; version: string | null; ok: boolean }>;
  /** dados consumidos: contrato, versão e quem oferece (na versão em uso pelo app) */
  requires: Array<{ contract: string; version: number; provider: string | null }>;
  /** dados oferecidos por este componente */
  provides: Array<{ contract: string; version: number }>;
  /** ciclo que a combinação de versões do app forma passando por este componente */
  cycle: string[] | null;
  versions: Array<Pick<VersionEntry, "version" | "kind" | "publishedAt"> & { bytes: number }>;
}

export interface Inventory {
  registry: string;
  issuedAt: number;
  expiresAt: number;
  editable: boolean;
  components: InventoryItem[];
}

export interface RemoteRegistry {
  getManifest(): Promise<Manifest>;
  refresh(): Promise<Manifest>;
  resolve(name: string, o?: VersionOverride): Promise<Resolution>;
  render(name: string, props?: Record<string, unknown>, o?: VersionOverride): Promise<RenderResult>;
  renderRSC(name: string, props?: Record<string, unknown>, o?: VersionOverride): Promise<RscResult>;
  describeClient(name: string, o?: VersionOverride): Promise<ClientDescriptor>;
  stylesFor(name: string, o?: VersionOverride): Promise<Artifact[]>;
  kindOf(name: string): Promise<RemoteKind>;
  /** dados que o componente declarou em `requires`, com os params tirados das props */
  requirementsOf(name: string, props: Record<string, unknown>, o?: VersionOverride): Promise<DataRequest[]>;
  /** executa o loader do dono do contrato (no servidor dele) e devolve o dado */
  loadData(req: DataRequest): Promise<unknown>;
  inventory(): Promise<Inventory>;
  /** troca a política de um componente (valida contra o manifesto antes de gravar) */
  setPolicy(name: string, policy: VersionPolicy): Promise<void>;
  /** configurações do app (modo de carregamento...) como estão gravadas; o padrão fica com a integração */
  hostSettings(): Promise<HostSettings>;
  setHostSettings(settings: HostSettings): Promise<void>;
  allowedOrigins: string[];
}

type Shared = Record<string, unknown>;

/** Um pedido de dado pronto para o loader do dono. */
export interface DataRequest {
  contract: string;
  version: number;
  params: Record<string, unknown>;
}

/** Contexto de aninhamento no SSR: quem está acima (para detectar ciclo). */
const NestingContext = React.createContext<readonly string[]>([]);
type Loaded = { r: Resolution; Component: ComponentType<Record<string, unknown>> };
/** Filhos pré-compilados do render em andamento (renderToString é síncrono: um por vez). */
let ssrNested: Map<string, Loaded> | null = null;

/** <Remote> do lado do servidor: entregue aos componentes pelo shared scope (@poc/remote-api). */
function ServerRemote({ name, props = {}, fallback = null }: { name: string; props?: Record<string, unknown>; fallback?: ReactNode }) {
  const chain = React.useContext(NestingContext);
  const child = ssrNested?.get(name);
  const blocked = nestedBlockReason(name, chain, Boolean(child));
  const d = child && descriptorOf(child.r);
  return React.createElement(
    "div",
    { ...nestedBoundaryProps(name, chain[chain.length - 1], d, blocked), suppressHydrationWarning: true },
    blocked || !child
      ? fallback
      : React.createElement(NestingContext.Provider, { value: [...chain, name] }, React.createElement(child.Component, props)),
  );
}

function descriptorOf(r: Resolution): NestedDescriptor {
  const art = r.entry.client ?? null;
  const url = art?.url ?? r.entry.server?.url ?? r.entry.rsc?.url ?? "";
  return { name: r.name, ...(r.owner ? { owner: r.owner } : {}), version: r.version, latest: r.latest, origin: url ? new URL(url).host : "", artifact: art };
}
type ModuleMap = Record<string, Record<string, { id: string; chunks: string[]; name: string }>>;

export function createRemoteRegistry(opts: RemoteRegistryOptions): RemoteRegistry {
  const registryUrl = opts.registryUrl.replace(/\/$/, "");
  const publicKey: KeyObject = createPublicKey({ key: Buffer.from(opts.publicKey, "base64"), format: "der", type: "spki" });
  const allowedOrigins = new Set(opts.allowedOrigins ?? [new URL(registryUrl).origin]);
  const ttl = opts.manifestTtlMs ?? 5_000;
  const timeoutMs = opts.timeoutMs ?? 1_500;
  const maxModules = opts.maxModules ?? 200;
  const streamTimeoutMs = opts.streamTimeoutMs ?? 10_000;
  const store = opts.versions;
  const defaultPolicy = opts.defaultPolicy ?? LATEST;

  // O "shared scope": únicos módulos que um componente remoto pode pedir
  // (React + a base do shadcn: cn e variantes).
  const shared: Shared = {
    react: React,
    "react/jsx-runtime": JSXRuntime,
    clsx: req("clsx"),
    "tailwind-merge": req("tailwind-merge"),
    "class-variance-authority": req("class-variance-authority"),
    "@poc/remote-api": { Remote: ServerRemote, readData: (d: Record<string, unknown> | undefined, c: string) => d?.[c] },
  };

  const state: { manifest: Manifest | null; etag: string | null; fetchedAt: number; inflight: Promise<Manifest> | null } = {
    manifest: null,
    etag: null,
    fetchedAt: 0,
    inflight: null,
  };
  /** chave = integrity (conteúdo imutável) */
  const modules = new Map<string, Promise<ComponentType<Record<string, unknown>>>>();

  async function fetchManifest(): Promise<Manifest> {
    const headers: Record<string, string> = state.etag ? { "if-none-match": state.etag } : {};
    const res = await request(`${registryUrl}/manifest.json`, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 304 && state.manifest) {
      state.fetchedAt = Date.now();
      return state.manifest;
    }
    if (!res.ok) throw new RemoteError("manifest_http", `HTTP ${res.status}`);

    const { payload, signature } = (await res.json()) as SignedManifest;
    // 1) autenticidade: só aceitamos o que foi assinado pela chave do registry
    if (!verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, "base64"))) {
      throw new RemoteError("bad_signature", "assinatura do manifesto inválida");
    }
    const m = JSON.parse(payload) as Manifest;
    if (m.schema !== 2) throw new RemoteError("schema", `formato de manifesto não suportado: ${m.schema}`);
    // 2) validade e anti-rollback (não aceita manifesto mais velho que o que já vimos)
    if (Date.now() > m.expiresAt) throw new RemoteError("expired", "manifesto expirado");
    if (state.manifest && m.issuedAt < state.manifest.issuedAt) {
      throw new RemoteError("rollback", "manifesto mais antigo que o atual");
    }
    // 3) origem dos artefatos, em todas as versões
    for (const [name, c] of Object.entries(m.components)) {
      if (!c.versions[c.latest]) throw new RemoteError("schema", `${name}: latest ${c.latest} não publicada`);
      for (const v of Object.values(c.versions)) {
        for (const art of [v.server, v.client, v.rsc, v.css]) {
          if (art && !allowedOrigins.has(new URL(art.url).origin)) {
            throw new RemoteError("origin", `${name}@${v.version}: origem não permitida ${art.url}`);
          }
        }
      }
    }
    // 4) componentes e telas só do app mobile (mfe.platforms: ["native"], sem bundle web) não
    //    existem para a web: some do inventário, das versões e da resolução deste host
    for (const [name, c] of Object.entries(m.components)) {
      const web = Object.entries(c.versions).filter(([, v]) => v.server || v.client || v.rsc);
      if (!web.length) delete m.components[name];
      else if (web.length !== Object.keys(c.versions).length) {
        m.components[name] = { ...c, versions: Object.fromEntries(web), latest: latestOf(web.map(([v]) => v)) };
      }
    }
    // 5) compatibilidade do shared scope (estilo Module Federation "singleton + requiredVersion")
    for (const [mod, range] of Object.entries(m.shared ?? {})) {
      if (mod === "react" && major(range) !== major(React.version)) {
        throw new RemoteError("shared_mismatch", `registry exige react ${range}, host tem ${React.version}`);
      }
    }

    state.manifest = m;
    state.etag = res.headers.get("etag");
    state.fetchedAt = Date.now();
    return m;
  }

  function revalidate(): Promise<Manifest> {
    // guarda extra: uma revalidação nunca fica "pendurada" bloqueando as próximas
    state.inflight ??= Promise.race([
      fetchManifest(),
      new Promise<never>((_, reject) => {
        const t = setTimeout(() => reject(new RemoteError("timeout", "manifesto não respondeu")), timeoutMs * 2);
        t.unref?.();
      }),
    ]).finally(() => (state.inflight = null));
    return state.inflight;
  }

  /** stale-while-revalidate: nunca bloqueia a request se já temos um manifesto válido. */
  async function getManifest(): Promise<Manifest> {
    if (!state.manifest) return revalidate();
    if (Date.now() - state.fetchedAt > ttl) {
      revalidate().catch((e: Error) => console.warn("[remote] revalidação falhou, usando manifesto em cache:", e.message));
    }
    return state.manifest;
  }

  // ---------- versões ----------

  const seen = new Set<string>();
  function markUsed(names: string[]) {
    const fresh = names.filter((n) => !seen.has(n));
    if (!fresh.length || !store) return;
    fresh.forEach((n) => seen.add(n));
    store.markUsed(fresh).catch((e: Error) => {
      fresh.forEach((n) => seen.delete(n));
      console.warn("[remote] não consegui registrar uso:", e.message);
    });
  }

  async function readConfig(): Promise<VersionConfig> {
    if (!store) return { components: {}, settings: {}, used: {} };
    try {
      return await store.read();
    } catch (e) {
      // store indisponível não derruba a página: cai para a política padrão
      console.warn("[remote] store de versões indisponível, usando a política padrão:", (e as Error).message);
      return { components: {}, settings: {}, used: {} };
    }
  }

  function resolveIn(m: Manifest, cfg: VersionConfig, name: string, version?: string): Resolution {
    const record = m.components[name];
    if (!record) throw new RemoteError("not_found", `componente "${name}" não existe no manifesto`);
    if (version !== undefined) {
      // prévia: versão pedida explicitamente, sem olhar a escolha do host
      if (!record.versions[version]) throw new RemoteError("not_found", `${name}@${version} não foi publicada`);
      return resolveVersion(name, record, { mode: "pinned", version });
    }
    const r = resolveVersion(name, record, cfg.components[name]?.policy ?? defaultPolicy);
    if (r.pinMissing) console.warn(`[remote] ${name}: versão fixada não existe mais, usando ${r.version}`);
    return r;
  }

  async function resolve(name: string, o: VersionOverride = {}): Promise<Resolution> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const r = resolveIn(m, cfg, name, o.version);
    // prévia não conta como uso pelo app
    if (o.version === undefined) markUsed([name, ...(r.entry.clientRefs ?? [])]);
    return r;
  }

  // ---------- island / client ----------

  async function compile(name: string, art: Artifact) {
    const res = await request(art.url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new RemoteError("artifact_http", `${name}: HTTP ${res.status}`);
    const code = await res.buffer();
    if (sri(code) !== art.integrity) throw new RemoteError("integrity", `${name}: hash não confere`);

    // Contexto vazio: sem process, sem require real, sem fetch, sem eval/new Function.
    // Obs.: vm NÃO é sandbox de segurança contra código malicioso — a confiança vem
    // de assinatura + SRI. O vm serve para limitar a superfície e evitar acidentes.
    const context = vm.createContext(
      { console, URL, Intl, setTimeout, clearTimeout },
      { codeGeneration: { strings: false, wasm: false }, name: `remote:${name}` },
    );
    const script = new vm.Script(`(function (module, exports, require) {${code}\n})`, { filename: art.url });
    const factory = script.runInContext(context, { timeout: 100 }) as (
      module: { exports: Record<string, unknown> },
      exports: Record<string, unknown>,
      require: (id: string) => unknown,
    ) => void;
    const mod: { exports: Record<string, unknown> } = { exports: {} };
    factory(mod, mod.exports, (id) => {
      if (!(id in shared)) throw new RemoteError("forbidden_require", `${name} tentou require("${id}")`);
      return shared[id];
    });
    const Comp = mod.exports.default ?? mod.exports;
    if (typeof Comp !== "function") throw new RemoteError("bad_export", `${name}: export default não é componente`);
    return Comp as ComponentType<Record<string, unknown>>;
  }

  /** Descritor serializável que a camada client do host usa para carregar o componente. */
  function clientDescriptor(r: Resolution): ClientDescriptor {
    const { name, entry } = r;
    if (!entry.client) throw new RemoteError("no_client", `${name}@${entry.version} não tem bundle de cliente`);
    return {
      ...(r.owner ? { owner: r.owner } : {}),
      name,
      version: entry.version,
      artifact: entry.client,
      origin: new URL(entry.client.url).host,
      allowedOrigins: [...allowedOrigins],
    };
  }

  async function loadResolved(r: Resolution): Promise<Loaded> {
    const { entry, name } = r;
    if (!entry.server) throw new RemoteError("wrong_kind", `${name} é "${entry.kind}", não tem bundle SSR`);
    const key = entry.server.integrity;
    if (!modules.has(key)) {
      const p = compile(name, entry.server);
      p.catch(() => modules.delete(key)); // não cacheia falha
      modules.set(key, p);
      if (modules.size > maxModules) modules.delete(modules.keys().next().value!);
    }
    return { r, Component: await modules.get(key)! };
  }

  async function load(name: string, o: VersionOverride) {
    return loadResolved(await resolve(name, o));
  }

  /**
   * Todos os filhos (<Remote>) abaixo de um componente, na versão que o app escolheu, até
   * MAX de profundidade. Um nome que já está no caminho (ciclo) não é seguido: o <Remote>
   * dele cai no fallback na hora de renderizar.
   */
  function nestedClosure(m: Manifest, cfg: VersionConfig, root: Resolution): Resolution[] {
    const found = new Map<string, Resolution>();
    const walk = (r: Resolution, path: string[]) => {
      if (path.length > 6) return;
      for (const child of Object.keys(r.entry.uses ?? {})) {
        if (path.includes(child) || !m.components[child]) continue;
        const cr = found.get(child) ?? resolveIn(m, cfg, child);
        found.set(child, cr);
        walk(cr, [...path, child]);
      }
    };
    walk(root, [root.name]);
    found.delete(root.name);
    return [...found.values()];
  }

  /**
   * Renderiza no servidor e devolve tudo que a ilha client-side precisa para hidratar.
   * Props precisam ser serializáveis (vão para o browser como JSON).
   */
  async function render(name: string, props: Record<string, unknown> = {}, o: VersionOverride = {}): Promise<RenderResult> {
    const t0 = performance.now();
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const { r, Component } = await load(name, o);
    // filhos pré-compilados ANTES do render: renderToString não espera download no meio
    const closure = nestedClosure(m, cfg, r);
    const children = await Promise.all(closure.filter((c) => c.entry.server).map(loadResolved));
    if (o.version === undefined) markUsed(closure.map((c) => c.name));
    ssrNested = new Map(children.map((c) => [c.r.name, c]));
    let html: string;
    try {
      html = renderToString(React.createElement(NestingContext.Provider, { value: [name] }, React.createElement(Component, props)));
    } finally {
      ssrNested = null;
    }
    return {
      ...(r.owner ? { owner: r.owner } : {}),
      nested: closure.map(descriptorOf),
      name,
      version: r.version,
      latest: r.latest,
      html,
      hydrate: r.entry.hydrate || false,
      client: r.entry.client ?? null,
      origin: new URL(r.entry.server!.url).host,
      renderMs: +(performance.now() - t0).toFixed(2),
    };
  }

  /**
   * Folhas de estilo (com SRI) que um componente precisa: a dele e a de cada componente de
   * cliente que ele referencia, cada um na versão escolhida por este host.
   */
  async function stylesFor(name: string, o: VersionOverride = {}): Promise<Artifact[]> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const r = resolveIn(m, cfg, name, o.version);
    const refs = (r.entry.clientRefs ?? []).map((n) => resolveIn(m, cfg, n).entry);
    const nested = nestedClosure(m, cfg, r).map((c) => c.entry);
    const seen = new Set<string>();
    return [r.entry, ...refs, ...nested]
      .map((e) => e.css)
      .filter((c): c is Artifact => Boolean(c) && !seen.has(c!.url) && Boolean(seen.add(c!.url)));
  }

  // ---------- RSC remoto (Flight) ----------

  // moduleMap do React: nome do componente → id opaco ligado ao artefato da versão escolhida.
  const moduleMaps = new Map<string, ModuleMap>();
  function moduleMapFor(m: Manifest, cfg: VersionConfig, refs: string[]): ModuleMap {
    const Host = opts.clientComponent;
    if (!Host) throw new RemoteError("config", "clientComponent não configurado no host");
    const resolved = refs.map((n) => resolveIn(m, cfg, n));
    const key = resolved.map((r) => `${r.name}@${r.entry.client?.integrity}`).join("|");
    const hit = moduleMaps.get(key);
    if (hit) return hit;
    const map: ModuleMap = {};
    for (const r of resolved) {
      const remote = clientDescriptor(r);
      const id = `${r.name}:${remote.artifact.integrity}`;
      // O "módulo" é um Server Component do host que devolve a referência de cliente do
      // host (RemoteClient) apontando para o bundle publicado. O React do host serializa
      // isso normalmente para o browser.
      const Ref = (props: Record<string, unknown>) => React.createElement(Host, { remote, props });
      Ref.displayName = `Remote(${r.name}@${r.version})`;
      registerClientModule(id, { default: Ref, __esModule: true });
      const meta = { id, chunks: [], name: "default" };
      map[r.name] = { default: meta, "*": meta };
    }
    if (moduleMaps.size > 100) moduleMaps.clear();
    moduleMaps.set(key, map);
    return map;
  }

  /**
   * Busca o payload Flight do servidor RSC do registry e devolve a árvore React
   * (com partes ainda pendentes como lazy → o React do host faz streaming delas).
   */
  async function renderRSC(name: string, props: Record<string, unknown> = {}, o: VersionOverride = {}): Promise<RscResult> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const r = resolveIn(m, cfg, name, o.version);
    const refs = r.entry.clientRefs ?? [];
    if (o.version === undefined) markUsed([name, ...refs]);
    if (r.entry.kind !== "rsc" || !r.entry.rsc) throw new RemoteError("wrong_kind", `${name} não é um componente RSC`);

    const ctrl = new AbortController();
    const headersTimer = setTimeout(() => ctrl.abort(new RemoteError("timeout", `${name}: sem resposta`)), timeoutMs);
    const streamTimer = setTimeout(() => ctrl.abort(new RemoteError("timeout", `${name}: stream longo demais`)), streamTimeoutMs);
    streamTimer.unref?.();
    let res;
    try {
      res = await request(r.entry.rsc.url, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/x-component" },
        body: JSON.stringify(props),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(headersTimer);
    }
    if (!res.ok) {
      clearTimeout(streamTimer);
      throw new RemoteError("rsc_http", `${name}: HTTP ${res.status}`);
    }
    const body = res.body.pipeThrough(new TransformStream({ flush: () => clearTimeout(streamTimer) }));
    const tree = (await flightClient.createFromReadableStream(body, {
      serverConsumerManifest: { moduleMap: moduleMapFor(m, cfg, refs), serverModuleMap: null, moduleLoading: null },
    })) as ReactNode;
    return { ...(r.owner ? { owner: r.owner } : {}), tree, version: r.version, latest: r.latest, origin: new URL(r.entry.rsc.url).host };
  }

  /** Descritor para consumir um componente no modo "client" (dentro da árvore do host). */
  async function describeClient(name: string, o: VersionOverride = {}): Promise<ClientDescriptor> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const r = await resolve(name, o);
    const closure = nestedClosure(m, cfg, r);
    if (o.version === undefined) markUsed(closure.map((c) => c.name));
    return { ...clientDescriptor(r), nested: closure.map(descriptorOf) };
  }

  // ---------- dados compartilhados (loader do dono) ----------

  async function requirementsOf(name: string, props: Record<string, unknown>, o: VersionOverride = {}): Promise<DataRequest[]> {
    const r = await resolve(name, o);
    return Object.entries(r.entry.requires ?? {}).map(([contract, req]: [string, DataRequirement]) => ({
      contract,
      version: req.version,
      params: Object.fromEntries((req.params ?? []).filter((k) => k in props).map((k) => [k, props[k]])),
    }));
  }

  /** Quem oferece o contrato, na versão do componente que o APP escolheu (versão em conjunto). */
  function providerOf(m: Manifest, cfg: VersionConfig, contract: string, version: number) {
    const found = Object.keys(m.components)
      .map((n) => resolveIn(m, cfg, n))
      .filter((r) => r.entry.provides?.[contract]?.version === version);
    if (found.length > 1) throw new RemoteError("data", `${contract}@${version} é oferecido por mais de um componente`);
    return found[0] ?? null;
  }

  async function loadData(reqData: DataRequest): Promise<unknown> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    const owner = providerOf(m, cfg, reqData.contract, reqData.version);
    if (!owner) throw new RemoteError("no_provider", `ninguém oferece ${reqData.contract}@${reqData.version}`);
    const loader = owner.entry.provides![reqData.contract]!;
    const res = await request(loader.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(reqData.params),
      signal: AbortSignal.timeout(timeoutMs * 2),
    });
    if (!res.ok) throw new RemoteError("data_http", `${reqData.contract}: HTTP ${res.status}`);
    return res.json();
  }

  async function kindOf(name: string): Promise<RemoteKind> {
    return (await resolve(name)).entry.kind ?? "island";
  }

  async function inventory(): Promise<Inventory> {
    const [m, cfg] = await Promise.all([getManifest(), readConfig()]);
    // grafo com as versões que ESTE app usa: combinação de versões fixadas pode formar ciclo
    const resolved = Object.fromEntries(Object.keys(m.components).map((n) => [n, resolveIn(m, cfg, n)]));
    const edges = Object.fromEntries(
      Object.entries(resolved).map(([n, r]) => [n, [...Object.keys(r.entry.uses ?? {}), ...(r.entry.clientRefs ?? [])]]),
    );
    const cycle = findCycle(edges);
    const components = Object.keys(m.components)
      .sort()
      .map((name): InventoryItem => {
        const r = resolved[name]!;
        const record = m.components[name]!;
        return {
          name,
          owner: record.owner ?? null,
          events: { emits: r.entry.events?.emits ?? [], listens: r.entry.events?.listens ?? [] },
          kind: r.entry.kind,
          used: name in cfg.used,
          version: r.version,
          latest: r.latest,
          policy: r.policy,
          updatedAt: cfg.components[name]?.updatedAt ?? null,
          divergent: r.divergent,
          pinMissing: r.pinMissing,
          preview: record.preview ?? null,
          embeds: r.entry.embeds ?? {},
          uses: Object.entries(r.entry.uses ?? {}).map(([child, range]) => {
            const v = resolved[child]?.version ?? null;
            return { name: child, range, version: v, ok: v !== null && satisfies(v, range) };
          }),
          requires: Object.entries(r.entry.requires ?? {}).map(([contract, req]) => ({
            contract,
            version: req.version,
            provider: providerOf(m, cfg, contract, req.version)?.name ?? null,
          })),
          provides: Object.entries(r.entry.provides ?? {}).map(([contract, p]) => ({ contract, version: p.version })),
          cycle: cycle && cycle.includes(name) ? cycle : null,
          versions: sortVersionsDesc(Object.keys(record.versions)).map((v) => {
            const e = record.versions[v]!;
            const bytes = [e.server, e.client, e.rsc, e.css].reduce((n, a) => n + (a?.size ?? 0), 0);
            return { version: v, kind: e.kind, publishedAt: e.publishedAt, bytes };
          }),
        };
      });
    return { registry: m.registry, issuedAt: m.issuedAt, expiresAt: m.expiresAt, editable: Boolean(store), components };
  }

  async function setPolicy(name: string, policy: VersionPolicy) {
    if (!store) throw new RemoteError("config", "este host não tem store de versões configurado");
    assertPolicy(name, policy);
    const m = await getManifest();
    const record = m.components[name];
    if (!record) throw new RemoteError("not_found", `componente "${name}" não existe no manifesto`);
    if (policy.mode === "pinned" && !record.versions[policy.version]) {
      throw new RemoteError("not_found", `${name}@${policy.version} não foi publicada`);
    }
    await store.setPolicy(name, policy.mode === "latest" ? { mode: "latest" } : { mode: "pinned", version: policy.version });
  }

  async function hostSettings(): Promise<HostSettings> {
    return (await readConfig()).settings;
  }

  async function setHostSettings(settings: HostSettings) {
    if (!store) throw new RemoteError("config", "este host não tem store de versões configurado");
    assertSettings(settings);
    await store.setSettings(settings);
  }

  return {
    getManifest,
    hostSettings,
    setHostSettings,
    /** força buscar o manifesto agora (usado pelo webhook de publicação) */
    refresh: () => revalidate(),
    resolve,
    render,
    renderRSC,
    describeClient,
    kindOf,
    requirementsOf,
    loadData,
    stylesFor,
    inventory,
    setPolicy,
    allowedOrigins: [...allowedOrigins],
  };
}

