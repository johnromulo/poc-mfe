// @poc/remote-runtime/server
// Motor server-side: busca o manifesto assinado, valida, baixa o bundle do componente,
// confere SRI, avalia num vm isolado (require allowlist) e renderiza HTML.
import vm from "node:vm";
import { createHash, createPublicKey, verify } from "node:crypto";

// Carregamos React/ReactDOM via require nativo (process.getBuiltinModule não é analisado
// por bundlers). Assim o Next não tenta empacotar react-dom/server na camada RSC e
// o componente remoto + renderToString usam a MESMA instância de React.
const { createRequire } = process.getBuiltinModule("node:module");
const req = createRequire(import.meta.url);
const React = req("react");
const JSXRuntime = req("react/jsx-runtime");
const { renderToString } = req("react-dom/server");
import { flightClient, registerClientModule } from "./flight.js";
import { request } from "./http.js";

const sri = (buf) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const major = (v) => Number(String(v).replace(/^[^\d]*/, "").split(".")[0]);

export class RemoteError extends Error {
  constructor(code, message) {
    super(`[remote:${code}] ${message}`);
    this.code = code;
  }
}

/**
 * @param {object} opts
 * @param {string} opts.registryUrl   origem do registry (ex.: http://localhost:4001)
 * @param {string} opts.publicKey     chave pública Ed25519 (SPKI DER em base64)
 * @param {string[]} [opts.allowedOrigins] origens de onde artefatos podem vir
 * @param {number} [opts.manifestTtlMs] janela "fresh" do manifesto (depois: stale-while-revalidate)
 * @param {number} [opts.timeoutMs]   timeout de rede
 * @param {number} [opts.maxModules]  tamanho do cache de módulos compilados
 * @param {any} [opts.clientComponent] componente "use client" do HOST que materializa uma
 *        referência de cliente remota (recebe { remote, props }). Necessário para RSC/client.
 * @param {number} [opts.streamTimeoutMs] tempo máximo de um stream RSC
 */
export function createRemoteRegistry(opts) {
  const registryUrl = opts.registryUrl.replace(/\/$/, "");
  const publicKey = createPublicKey({ key: Buffer.from(opts.publicKey, "base64"), format: "der", type: "spki" });
  const allowedOrigins = new Set(opts.allowedOrigins ?? [new URL(registryUrl).origin]);
  const ttl = opts.manifestTtlMs ?? 5_000;
  const timeoutMs = opts.timeoutMs ?? 1_500;
  const maxModules = opts.maxModules ?? 200;
  const streamTimeoutMs = opts.streamTimeoutMs ?? 10_000;

  // O "shared scope": únicos módulos que um componente remoto pode pedir.
  const shared = { react: React, "react/jsx-runtime": JSXRuntime };

  const state = { manifest: null, etag: null, fetchedAt: 0, inflight: null };
  /** @type {Map<string, Promise<Function>>} chave = integrity (conteúdo imutável) */
  const modules = new Map();

  async function fetchManifest() {
    const headers = state.etag ? { "if-none-match": state.etag } : {};
    const res = await request(`${registryUrl}/manifest.json`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 304 && state.manifest) {
      state.fetchedAt = Date.now();
      return state.manifest;
    }
    if (!res.ok) throw new RemoteError("manifest_http", `HTTP ${res.status}`);

    const { payload, signature } = await res.json();
    // 1) autenticidade: só aceitamos o que foi assinado pela chave do registry
    if (!verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, "base64"))) {
      throw new RemoteError("bad_signature", "assinatura do manifesto inválida");
    }
    const m = JSON.parse(payload);
    // 2) validade e anti-rollback (não aceita manifesto mais velho que o que já vimos)
    if (Date.now() > m.expiresAt) throw new RemoteError("expired", "manifesto expirado");
    if (state.manifest && m.issuedAt < state.manifest.issuedAt) {
      throw new RemoteError("rollback", "manifesto mais antigo que o atual");
    }
    // 3) origem dos artefatos
    for (const [name, c] of Object.entries(m.components)) {
      for (const art of [c.server, c.client, c.rsc, c.css].filter(Boolean)) {
        if (!allowedOrigins.has(new URL(art.url).origin)) {
          throw new RemoteError("origin", `${name}: origem não permitida ${art.url}`);
        }
      }
    }
    // 4) compatibilidade do shared scope (estilo Module Federation "singleton + requiredVersion")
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

  function revalidate() {
    // guarda extra: uma revalidação nunca fica "pendurada" bloqueando as próximas
    state.inflight ??= Promise.race([
      fetchManifest(),
      new Promise((_, reject) => {
        const t = setTimeout(() => reject(new RemoteError("timeout", "manifesto não respondeu")), timeoutMs * 2);
        t.unref?.();
      }),
    ]).finally(() => (state.inflight = null));
    return state.inflight;
  }

  /** stale-while-revalidate: nunca bloqueia a request se já temos um manifesto válido. */
  async function getManifest() {
    if (!state.manifest) return revalidate();
    if (Date.now() - state.fetchedAt > ttl) {
      revalidate().catch((e) => console.warn("[remote] revalidação falhou, usando manifesto em cache:", e.message));
    }
    return state.manifest;
  }

  async function compile(name, art) {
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
    const factory = script.runInContext(context, { timeout: 100 });
    const mod = { exports: {} };
    factory(mod, mod.exports, (id) => {
      if (!(id in shared)) throw new RemoteError("forbidden_require", `${name} tentou require("${id}")`);
      return shared[id];
    });
    const Comp = mod.exports.default ?? mod.exports;
    if (typeof Comp !== "function") throw new RemoteError("bad_export", `${name}: export default não é componente`);
    return Comp;
  }

  function getEntry(m, name) {
    const entry = m.components[name];
    if (!entry) throw new RemoteError("not_found", `componente "${name}" não existe no manifesto`);
    return entry;
  }

  /** Descritor serializável que a camada client do host usa para carregar o componente. */
  function clientDescriptor(name, entry) {
    if (!entry.client) throw new RemoteError("no_client", `${name} não tem bundle de cliente`);
    return {
      name,
      version: entry.version,
      artifact: entry.client,
      origin: new URL(entry.client.url).host,
      allowedOrigins: [...allowedOrigins],
    };
  }

  async function load(name) {
    const m = await getManifest();
    const entry = getEntry(m, name);
    if (!entry.server) throw new RemoteError("wrong_kind", `${name} é "${entry.kind}", não tem bundle SSR`);
    const key = entry.server.integrity;
    if (!modules.has(key)) {
      const p = compile(name, entry.server);
      p.catch(() => modules.delete(key)); // não cacheia falha
      modules.set(key, p);
      if (modules.size > maxModules) modules.delete(modules.keys().next().value);
    }
    return { entry, Component: await modules.get(key) };
  }

  /**
   * Renderiza no servidor e devolve tudo que a ilha client-side precisa para hidratar.
   * Props precisam ser serializáveis (vão para o browser como JSON).
   */
  async function render(name, props = {}) {
    const t0 = performance.now();
    const { entry, Component } = await load(name);
    const html = renderToString(React.createElement(Component, props));
    return {
      name,
      version: entry.version,
      html,
      hydrate: entry.hydrate || false,
      client: entry.client ?? null,
      origin: new URL(entry.server.url).host,
      renderMs: +(performance.now() - t0).toFixed(2),
    };
  }

  /**
   * Folhas de estilo (com SRI) que um componente precisa: a dele e a de cada componente
   * de cliente que ele referencia (um RSC que renderiza product-card leva o CSS do card).
   */
  async function stylesFor(name) {
    const m = await getManifest();
    const entry = getEntry(m, name);
    const names = [name, ...(entry.clientRefs ?? [])];
    return names.map((n) => m.components[n]?.css).filter(Boolean);
  }

  // ---------- RSC remoto (Flight) ----------

  // moduleMap do React por manifesto: nome do componente → id opaco ligado ao manifesto.
  const moduleMaps = new WeakMap();
  function moduleMapFor(m) {
    if (moduleMaps.has(m)) return moduleMaps.get(m);
    if (!opts.clientComponent) throw new RemoteError("config", "clientComponent não configurado no host");
    const map = {};
    for (const [name, entry] of Object.entries(m.components)) {
      if (!entry.client) continue;
      const id = `${m.issuedAt}:${name}:${entry.client.integrity}`;
      const remote = clientDescriptor(name, entry);
      // O "módulo" é um Server Component do host que devolve a referência de cliente do
      // host (RemoteClient) apontando para o bundle publicado. O React do host serializa
      // isso normalmente para o browser.
      const Ref = (props) => React.createElement(opts.clientComponent, { remote, props });
      Ref.displayName = `Remote(${name})`;
      registerClientModule(id, { default: Ref, __esModule: true });
      const meta = { id, chunks: [], name: "default" };
      map[name] = { default: meta, "*": meta };
    }
    moduleMaps.set(m, map);
    return map;
  }

  /**
   * Busca o payload Flight do servidor RSC do registry e devolve a árvore React
   * (com partes ainda pendentes como lazy → o React do host faz streaming delas).
   */
  async function renderRSC(name, props = {}) {
    const m = await getManifest();
    const entry = getEntry(m, name);
    if (entry.kind !== "rsc") throw new RemoteError("wrong_kind", `${name} não é um componente RSC`);

    const ctrl = new AbortController();
    const headersTimer = setTimeout(() => ctrl.abort(new RemoteError("timeout", `${name}: sem resposta`)), timeoutMs);
    const streamTimer = setTimeout(() => ctrl.abort(new RemoteError("timeout", `${name}: stream longo demais`)), streamTimeoutMs);
    streamTimer.unref?.();
    let res;
    try {
      res = await request(entry.rsc.url, {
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
    const body = res.body.pipeThrough(
      new TransformStream({ flush: () => clearTimeout(streamTimer) }),
    );
    const tree = await flightClient.createFromReadableStream(body, {
      serverConsumerManifest: { moduleMap: moduleMapFor(m), serverModuleMap: null, moduleLoading: null },
    });
    return { tree, version: entry.version, origin: new URL(entry.rsc.url).host };
  }

  /** Descritor para consumir um componente no modo "client" (dentro da árvore do host). */
  async function describeClient(name) {
    const m = await getManifest();
    return clientDescriptor(name, getEntry(m, name));
  }

  async function kindOf(name) {
    const m = await getManifest();
    return getEntry(m, name).kind ?? "island";
  }

  /** força buscar o manifesto agora (usado pelo webhook de publicação) */
  const refresh = () => revalidate();

  return {
    getManifest,
    refresh,
    load,
    render,
    renderRSC,
    describeClient,
    kindOf,
    stylesFor,
    allowedOrigins: [...allowedOrigins],
  };
}
