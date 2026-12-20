// HUB de componentes: o ponto único que liga todos os times. Ele NÃO compila nem recebe upload:
// os times são cadastrados uma vez (hub/teams.json) e publicam no próprio ambiente; o hub PUXA.
//   - sincroniza cada time quando ele avisa (POST /hooks/published) e por polling (ETag)
//   - confere a assinatura do TIME e as regras globais (dono do nome, contrato e evento,
//     versão imutável, faixas, ciclo no grafo de todos os times)
//   - junta tudo num manifesto GLOBAL assinado com a chave do hub (a única que os apps conhecem)
//   - serve os artefatos dos times em cache (imutáveis) e repassa RSC e loaders ao servidor do time
//   - POST /validate: o CI do time pergunta antes de publicar
//   - GET /teams: estado de cada time (última sincronização, recusas)
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { latestOf, type Manifest, type SignedManifest, type TeamInfo } from "@poc/remote-runtime/manifest";
import { restoreHubSeed } from "./seed.js";
import { fingerprint, fingerprintMatches, validateCatalog, type Catalog } from "./rules.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HUB_URL = (process.env.REGISTRY_PUBLIC_URL ?? "http://localhost:4001").replace(/\/$/, "");
const PORT = Number(process.env.PORT ?? new URL(HUB_URL).port ?? 4001);
const POLL_MS = Number(process.env.HUB_POLL_MS ?? 15_000);
// dev:all → HUB_DEV=1: a mesma versão pode ser republicada com outro conteúdo (avisa em vez de recusar).
// Em produção, nunca: versão publicada é imutável.
const DEV = process.env.HUB_DEV === "1";
const MANIFEST_TTL_MS = 7 * 24 * 3600 * 1000;
// HUB_REGISTRATIONS_FILE: outro cadastro (ex.: um hub de teste com os times em outras portas)
const REG_FILE = process.env.HUB_REGISTRATIONS_FILE ?? path.join(root, "hub", "teams.json");
// HUB_STORAGE_DIR: outro diretório (ex.: um segundo hub de teste não mexe no estado deste)
const HUB_DIR = process.env.HUB_STORAGE_DIR ?? path.join(root, "storage", "hub");
const CACHE_DIR = path.join(HUB_DIR, "cache");
const MEDIA_DIR = path.join(root, "media");
const WEBHOOKS = (process.env.REGISTRY_WEBHOOKS ?? "http://localhost:3000/api/remote-revalidate").split(",").map((u) => u.trim()).filter(Boolean);
const DEFAULT_SHARED = { react: "^19.0.0", "react/jsx-runtime": "^19.0.0" };

/** Cadastro de um time no hub (feito uma vez: hub-register). */
type Registration = {
  name: string;
  description?: string;
  /** onde o hub puxa o manifesto do time */
  manifestUrl: string;
  /** origem do ambiente do time: todo artefato, RSC e loader dele tem que estar aqui */
  origin: string;
  /** chave pública do time (SPKI DER base64): só manifesto assinado por ela é aceito */
  publicKey: string;
  contracts: string[];
  events: string[];
  registeredAt: number;
};

type TeamState = {
  manifest: Manifest | null; // último manifesto ACEITO do time
  etag: string | null;
  lastSync: number | null;
  lastError: string | null;
  inflight: Promise<SyncResult> | null;
};
type SyncResult = { ok: boolean; changed?: boolean; errors?: string[] };
type HubIndex = { owners: Record<string, string>; seen: Record<string, Record<string, string>> };

const hubKey: KeyObject = (() => {
  const fromEnv = process.env.REGISTRY_PRIVATE_KEY?.trim();
  if (fromEnv) return createPrivateKey({ key: Buffer.from(fromEnv, "base64"), format: "der", type: "pkcs8" });
  const file = path.join(root, "keys/registry.key");
  if (existsSync(file)) return createPrivateKey(readFileSync(file));
  throw new Error("sem chave do hub: copie platform/registry/.env.example para .env");
})();

let registrations: Record<string, Registration> = {};
const teamKeys = new Map<string, KeyObject>();
const teams = new Map<string, TeamState>();
mkdirSync(path.join(HUB_DIR, "teams"), { recursive: true });
const indexFile = path.join(HUB_DIR, "index.json");
// clone novo: o hub já começa sabendo o que foi aceito (histórico versionado em seed/)
restoreHubSeed(HUB_DIR);
const hubIndex: HubIndex = existsSync(indexFile) ? (JSON.parse(readFileSync(indexFile, "utf8")) as HubIndex) : { owners: {}, seen: {} };
let regMtime = -1;

/**
 * Lê o cadastro (hub/teams.json) quando ele muda — sem reiniciar o hub. Time novo entra e é
 * sincronizado; time removido sai do manifesto global. (Em produção: cadastro por API + banco.)
 */
function loadRegistrations(): { added: string[]; removed: string[] } {
  const mtime = existsSync(REG_FILE) ? statSync(REG_FILE).mtimeMs : 0;
  if (mtime === regMtime) return { added: [], removed: [] };
  regMtime = mtime;
  const next = mtime ? (JSON.parse(readFileSync(REG_FILE, "utf8")) as Record<string, Registration>) : {};
  const added = Object.keys(next).filter((n) => !teams.has(n));
  const removed = [...teams.keys()].filter((n) => !next[n]);
  registrations = next;
  teamKeys.clear();
  for (const r of Object.values(next)) teamKeys.set(r.name, createPublicKey({ key: Buffer.from(r.publicKey, "base64"), format: "der", type: "spki" }));
  for (const n of removed) teams.delete(n);
  for (const n of added) {
    // último manifesto aceito sobrevive a reinício do hub (e a time fora do ar)
    const saved = path.join(HUB_DIR, "teams", `${n}.json`);
    const manifest = existsSync(saved) ? (JSON.parse(readFileSync(saved, "utf8")) as Manifest) : null;
    teams.set(n, { manifest, etag: null, lastSync: null, lastError: null, inflight: null });
  }
  return { added, removed };
}
loadRegistrations();

/** Checa o cadastro; se mudou, sincroniza quem entrou e refaz o manifesto global. */
async function refreshRegistrations() {
  const { added, removed } = loadRegistrations();
  if (!added.length && !removed.length) return;
  if (added.length) log(`cadastro: time(s) novo(s) ${added.join(", ")} — sincronizando`);
  if (removed.length) log(`cadastro: time(s) removido(s) ${removed.join(", ")} — componentes saem do manifesto global`);
  await Promise.all(added.map(sync));
  await rebuildGlobal();
}

/** caminho público no hub → URL original no ambiente do time (só o que está em manifesto aceito) */
let allowed = new Map<string, string>();
let globalSigned: string | null = existsSync(path.join(HUB_DIR, "manifest.json")) ? readFileSync(path.join(HUB_DIR, "manifest.json"), "utf8") : null;

const log = (...a: unknown[]) => console.log("[hub]", ...a);

// ---------------------------------------------------------------- validação

function verifyWith(key: KeyObject | undefined, data: string, signatureB64: string): boolean {
  return Boolean(key) && verify(null, Buffer.from(data), key!, Buffer.from(signatureB64, "base64"));
}

/** Regras do hub para o manifesto candidato de um time. Vazio = aceito. */
function validateTeam(reg: Registration, m: Manifest): string[] {
  const errors: string[] = [];
  if (m.schema !== 2) errors.push(`formato de manifesto não suportado: ${m.schema}`);
  if (m.team && m.team !== reg.name) errors.push(`manifesto diz ser do time ${m.team}, mas foi assinado pelo time ${reg.name}`);
  const allEvents = new Set(Object.values(registrations).flatMap((r) => r.events));
  for (const [name, record] of Object.entries(m.components)) {
    // dono do nome: quem publicou primeiro (ou outro time que já tenha o componente aceito)
    const other = [...teams.entries()].find(([t, s]) => t !== reg.name && s.manifest?.components[name]);
    const owner = hubIndex.owners[name] ?? other?.[0];
    if (owner && owner !== reg.name) errors.push(`o componente "${name}" pertence ao time ${owner}; o time ${reg.name} não pode publicá-lo`);
    for (const e of Object.values(record.versions)) {
      const id = `${name}@${e.version}`;
      for (const url of [e.server?.url, e.client?.url, e.css?.url, e.skeleton?.url, e.native?.url, e.rsc?.url, ...Object.values(e.provides ?? {}).map((p) => p.url)]) {
        if (url && !url.startsWith(reg.origin + "/")) errors.push(`${id}: artefato fora do ambiente cadastrado do time (${url})`);
      }
      for (const contract of Object.keys(e.provides ?? {})) {
        const prefix = contract.split(".")[0]!;
        if (!reg.contracts.includes(prefix)) errors.push(`${id} oferece ${contract}, mas o prefixo "${prefix}" não é do time ${reg.name}`);
      }
      for (const ev of [...(e.events?.emits ?? []), ...(e.events?.listens ?? [])]) {
        if (!allEvents.has(ev)) errors.push(`${id} usa o evento "${ev}", que nenhum time cadastrado define`);
      }
      const seen = hubIndex.seen[name]?.[e.version];
      // o hub sabe se a versão que ele já aceitou tinha bundle nativo retroativo (pode ser regerado)
      const wasBackfill = teams.get(reg.name)?.manifest?.components[name]?.versions[e.version]?.nativeBackfill === true;
      if (seen && !fingerprintMatches(seen, e, wasBackfill)) {
        if (DEV) log(`dev: ${id} republicada com outro conteúdo (em produção seria recusada)`);
        else errors.push(`${id} já foi aceita com outro conteúdo: versão publicada é imutável`);
      }
    }
  }
  if (errors.length) return errors;
  // regras globais: o catálogo de TODOS os times, com o candidato no lugar do atual
  const catalog: Catalog = {};
  for (const [t, s] of teams) {
    const comps = t === reg.name ? m.components : (s.manifest?.components ?? {});
    for (const [n, c] of Object.entries(comps)) catalog[n] = c.versions;
  }
  return validateCatalog(catalog, (n, v) => !hubIndex.seen[n]?.[v]);
}

// ---------------------------------------------------------------- sincronização

async function sync(name: string): Promise<SyncResult> {
  const state = teams.get(name);
  const reg = registrations[name];
  if (!state || !reg) return { ok: false, errors: [`time "${name}" não está cadastrado no hub`] };
  state.inflight ??= (async (): Promise<SyncResult> => {
    try {
      const res = await fetch(reg.manifestUrl, {
        headers: state.etag ? { "if-none-match": state.etag } : {},
        signal: AbortSignal.timeout(5_000),
      });
      state.lastSync = Date.now();
      if (res.status === 304) return { ok: true, changed: false };
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${reg.manifestUrl}`);
      const { payload, signature } = (await res.json()) as SignedManifest;
      if (!verifyWith(teamKeys.get(name), payload, signature)) throw new Error("assinatura do time inválida");
      const m = JSON.parse(payload) as Manifest;
      if (state.manifest && m.issuedAt <= state.manifest.issuedAt && JSON.stringify(m.components) === JSON.stringify(state.manifest.components)) {
        state.etag = res.headers.get("etag");
        return { ok: true, changed: false };
      }
      const errors = validateTeam(reg, m);
      if (errors.length) {
        state.lastError = errors.join(" | ");
        log(`time ${name}: versão RECUSADA (o hub continua com a anterior) → ${state.lastError}`);
        return { ok: false, errors };
      }
      accept(name, m);
      state.etag = res.headers.get("etag");
      state.lastError = null;
      return { ok: true, changed: true };
    } catch (e) {
      state.lastError = (e as Error).message;
      return { ok: false, errors: [state.lastError] };
    } finally {
      state.inflight = null;
    }
  })();
  return state.inflight;
}

function accept(name: string, m: Manifest) {
  teams.get(name)!.manifest = m;
  writeFileSync(path.join(HUB_DIR, "teams", `${name}.json`), JSON.stringify(m));
  for (const [cname, record] of Object.entries(m.components)) {
    hubIndex.owners[cname] = name;
    for (const e of Object.values(record.versions)) (hubIndex.seen[cname] ??= {})[e.version] = fingerprint(e);
  }
  writeFileSync(indexFile, JSON.stringify(hubIndex, null, 2) + "\n");
  const versions = Object.values(m.components).reduce((n, c) => n + Object.keys(c.versions).length, 0);
  log(`time ${name}: aceito (${Object.keys(m.components).length} componentes, ${versions} versões)`);
  void rebuildGlobal();
}

/** URL do ambiente do time → URL do hub (os apps só falam com o hub). */
function viaHub(reg: Registration, url: string): string {
  const out = `${HUB_URL}/t/${reg.name}${url.slice(reg.origin.length)}`;
  allowed.set(new URL(out).pathname, url);
  return out;
}

async function rebuildGlobal() {
  allowed = new Map();
  const components: Manifest["components"] = {};
  let shared: Record<string, string> = DEFAULT_SHARED;
  for (const [name, s] of teams) {
    const reg = registrations[name]!;
    if (!s.manifest) continue;
    shared = s.manifest.shared ?? shared;
    for (const [cname, record] of Object.entries(s.manifest.components)) {
      const versions = Object.fromEntries(
        Object.entries(record.versions).map(([v, e]) => [
          v,
          {
            ...e,
            ...(e.server ? { server: { ...e.server, url: viaHub(reg, e.server.url) } } : {}),
            ...(e.client ? { client: { ...e.client, url: viaHub(reg, e.client.url) } } : {}),
            ...(e.css ? { css: { ...e.css, url: viaHub(reg, e.css.url) } } : {}),
            ...(e.skeleton ? { skeleton: { ...e.skeleton, url: viaHub(reg, e.skeleton.url) } } : {}),
            ...(e.native ? { native: { ...e.native, url: viaHub(reg, e.native.url) } } : {}),
            ...(e.rsc ? { rsc: { ...e.rsc, url: viaHub(reg, e.rsc.url) } } : {}),
            ...(e.provides
              ? { provides: Object.fromEntries(Object.entries(e.provides).map(([c, p]) => [c, { ...p, url: viaHub(reg, p.url) }])) }
              : {}),
          },
        ]),
      );
      components[cname] = { owner: name, latest: latestOf(Object.keys(versions)), versions, ...(record.preview ? { preview: record.preview } : {}) };
    }
  }
  const teamsInfo: Record<string, TeamInfo> = Object.fromEntries(
    Object.values(registrations).map((r) => [r.name, { description: r.description, contracts: r.contracts, events: r.events }]),
  );
  if (!Object.keys(components).length) return; // nenhum time aceito ainda: não publica manifesto vazio
  const previous = globalSigned ? (JSON.parse((JSON.parse(globalSigned) as SignedManifest).payload) as Manifest) : null;
  if (previous && JSON.stringify(previous.components) === JSON.stringify(components) && JSON.stringify(previous.teams) === JSON.stringify(teamsInfo)) {
    return;
  }
  const now = Date.now();
  const manifest: Manifest = { schema: 2, registry: HUB_URL, issuedAt: now, expiresAt: now + MANIFEST_TTL_MS, shared, teams: teamsInfo, components };
  const payload = JSON.stringify(manifest);
  globalSigned = JSON.stringify({ payload, signature: sign(null, Buffer.from(payload), hubKey).toString("base64") } satisfies SignedManifest);
  writeFileSync(path.join(HUB_DIR, "manifest.json"), globalSigned);
  log(
    `manifesto global assinado ${new Date(now).toLocaleTimeString()} → ` +
      Object.entries(components)
        .map(([n, c]) => `${c.owner}/${n}@${c.latest}`)
        .join(" · "),
  );
  const changed = Object.keys(components).filter((n) => JSON.stringify(previous?.components[n]) !== JSON.stringify(components[n]));
  if (previous && changed.length) await notifyHosts(now, changed);
}

// Webhook para os micro front-ends: invalidam o cache (use cache) dos componentes que mudaram.
async function notifyHosts(issuedAt: number, changed: string[]) {
  const body = JSON.stringify({ issuedAt, changed });
  const signature = sign(null, Buffer.from(body), hubKey).toString("base64");
  await Promise.all(
    WEBHOOKS.map(async (url) => {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-registry-signature": signature },
          body,
          signal: AbortSignal.timeout(3000),
        });
        log(`webhook ${url} → ${r.status} (${changed.join(", ")})`);
      } catch (e) {
        const err = e as Error & { cause?: { code?: string } };
        log(`webhook ${url} indisponível (${err.cause?.code ?? err.message})`);
      }
    }),
  );
}

// ---------------------------------------------------------------- HTTP

async function readBody(req: IncomingMessage, max = 4 * 1024 * 1024): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length;
    if (size > max) throw Object.assign(new Error("corpo grande demais"), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const json = (res: ServerResponse, status: number, body: unknown) =>
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body));

/** Corpo assinado pelo time (CI): x-team-signature = Ed25519(corpo) com a chave do time. */
async function teamRequest(req: IncomingMessage): Promise<{ team: string; body: Record<string, unknown> }> {
  const raw = await readBody(req);
  const body = JSON.parse(raw) as Record<string, unknown>;
  const team = String(body.team ?? "");
  if (!registrations[team]) throw Object.assign(new Error(`time "${team}" não está cadastrado no hub`), { status: 404 });
  if (!verifyWith(teamKeys.get(team), raw, String(req.headers["x-team-signature"] ?? ""))) {
    throw Object.assign(new Error("assinatura do time inválida"), { status: 401 });
  }
  return { team, body };
}

const TYPES: Record<string, string> = { ".json": "application/json", ".mjs": "text/javascript", ".cjs": "text/javascript", ".js": "text/javascript", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg" };

/** Artefato de time: cache no hub (imutável); se não está em cache, busca no ambiente do time. */
async function serveArtifact(res: ServerResponse, pathname: string) {
  const original = allowed.get(pathname);
  if (!original) return res.writeHead(404).end("not found");
  const file = path.normalize(path.join(CACHE_DIR, pathname.slice("/t/".length)));
  if (!file.startsWith(CACHE_DIR + path.sep)) return res.writeHead(403).end();
  let body: Buffer;
  if (existsSync(file)) body = await readFile(file);
  else {
    const r = await fetch(original, { signal: AbortSignal.timeout(5_000) });
    if (!r.ok) return res.writeHead(502).end(`time indisponível (${r.status})`);
    body = Buffer.from(await r.arrayBuffer());
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  res.writeHead(200, {
    "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Access-Control-Allow-Origin": "*",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
  }).end(body);
}

/** RSC e loaders rodam no servidor do TIME: o hub só repassa (stream). */
async function proxyToTeam(req: IncomingMessage, res: ServerResponse, pathname: string) {
  const original = allowed.get(pathname);
  if (!original) return res.writeHead(404).end();
  const body = await readBody(req, 64 * 1024);
  const r = await fetch(original, {
    method: "POST",
    headers: { "content-type": String(req.headers["content-type"] ?? "application/json"), accept: String(req.headers.accept ?? "*/*") },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  res.writeHead(r.status, { "Content-Type": r.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "no-store" });
  if (r.body) Readable.fromWeb(r.body as import("node:stream/web").ReadableStream).pipe(res);
  else res.end();
}

createServer(async (req, res) => {
  const pathname = new URL(req.url ?? "/", "http://x").pathname;
  try {
    if (req.method === "GET" && pathname === "/manifest.json") {
      if (!globalSigned) return res.writeHead(503).end("hub ainda sem manifesto");
      const etag = `"${createHash("sha1").update(globalSigned).digest("hex")}"`;
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Access-Control-Allow-Origin", "*");
      if (req.headers["if-none-match"] === etag) return res.writeHead(304).end();
      return res.writeHead(200, { "Content-Type": "application/json" }).end(globalSigned);
    }
    if (req.method === "GET" && pathname === "/teams") {
      return json(
        res,
        200,
        Object.fromEntries(
          [...teams].map(([n, s]) => [
            n,
            {
              ...registrations[n],
              publicKey: undefined,
              components: Object.keys(s.manifest?.components ?? {}),
              lastSync: s.lastSync,
              lastError: s.lastError,
            },
          ]),
        ),
      );
    }
    if (req.method === "GET" && pathname.startsWith("/media/")) {
      const file = path.normalize(path.join(MEDIA_DIR, pathname.slice("/media".length)));
      if (!file.startsWith(MEDIA_DIR + path.sep) || !existsSync(file)) return res.writeHead(404).end();
      return res
        .writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin" })
        .end(await readFile(file));
    }
    if (req.method === "GET" && pathname.startsWith("/t/")) return serveArtifact(res, pathname);
    if (req.method === "POST" && /^\/t\/[a-z0-9-]+\/(rsc|data)\//.test(pathname)) return proxyToTeam(req, res, pathname);
    if (req.method === "POST") await refreshRegistrations();
    if (req.method === "POST" && pathname === "/validate") {
      // o CI do time pergunta ANTES de publicar: o catálogo global continua válido com esta versão?
      const { team, body } = await teamRequest(req);
      if (!verifyWith(teamKeys.get(team), String(body.payload ?? ""), String(body.signature ?? ""))) {
        return json(res, 401, { ok: false, errors: ["manifesto não assinado pela chave do time"] });
      }
      const errors = validateTeam(registrations[team]!, JSON.parse(String(body.payload)) as Manifest);
      return json(res, errors.length ? 422 : 200, { ok: !errors.length, errors });
    }
    if (req.method === "POST" && pathname === "/hooks/published") {
      // o time avisa que publicou; o hub PUXA do ambiente dele (não recebe arquivo nenhum)
      const { team } = await teamRequest(req);
      const r = await sync(team);
      return json(res, r.ok ? 200 : 422, r);
    }
    res.writeHead(404).end();
  } catch (e) {
    const err = e as Error & { status?: number };
    if (!res.headersSent) json(res, err.status ?? 500, { ok: false, errors: [err.message] });
  }
}).listen(PORT, async () => {
  log(`hub em ${HUB_URL} · times cadastrados: ${Object.keys(registrations).join(", ") || "nenhum"}`);
  await rebuildGlobal(); // a partir do último estado aceito (sobrevive a reinício)
  // primeira sincronização com tentativas (os ambientes dos times podem subir depois)
  for (let i = 0; i < 10; i++) {
    const results = await Promise.all(Object.keys(registrations).map(sync));
    if (results.every((r) => r.ok)) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  setInterval(() => void Promise.all(Object.keys(registrations).map(sync)), POLL_MS).unref();
  setInterval(() => void refreshRegistrations(), 2_000).unref();
});
