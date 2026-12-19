// Publicação dos componentes dos times. Para cada pacote em teams/<time>/components/ gera artefatos imutáveis e
// endereçados por conteúdo:
//   *.server.cjs -> avaliado no Node do host (SSR) dentro de um vm com require allowlist
//   *.client.mjs -> carregado no browser, verificado por SRI e hidratado
//   *.css        -> utilitários Tailwind só das classes que o componente usa
//   rsc/*.mjs    -> executado pelo servidor RSC do registry (não é público)
// React NÃO vai no bundle: vem do "shared scope" do host (ideia do Module Federation).
//
// Versões: storage/index.json guarda TODAS as versões já publicadas. Uma versão publicada é
// imutável — publicar de novo a mesma versão com outro conteúdo é recusado (suba a versão no
// package.json). O manifesto assinado lista todas; cada host escolhe a sua (ver tela de versões).
import * as esbuild from "esbuild";
import { createHash, createPrivateKey, sign, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  COMPONENT_NAME_RE,
  VERSION_RE,
  findCycle,
  latestOf,
  satisfies,
  type ComponentPreview,
  type DataRequirement,
  type HydrateMode,
  type Manifest,
  type RemoteKind,
  type SignedManifest,
  type TeamInfo,
  type VersionEntry,
} from "@poc/remote-runtime/manifest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
const req = createRequire(import.meta.url);

// Cada time tem uma pasta teams/<time>/ com team.json (o que é dele) e components/<nome>/ (os
// pacotes que publica, com versão e modo de consumo no campo "mfe"). O registry descobre e publica.
// --team <time> publica só aquele time (como faria o CI do repositório dele).
const TEAMS_DIR = path.join(repo, "teams");
const ONLY_TEAM = (() => {
  const i = process.argv.indexOf("--team");
  return i === -1 ? null : (process.argv[i + 1] ?? null);
})();
const STORAGE = path.join(root, "storage");
const PUBLIC_DIR = path.join(STORAGE, "public"); // servido em REGISTRY_PUBLIC_URL
const RSC_DIR = path.join(STORAGE, "rsc"); // NÃO é público: só o servidor RSC do registry lê
const INDEX_FILE = path.join(STORAGE, "index.json");
const PUBLIC_URL = process.env.REGISTRY_PUBLIC_URL ?? "http://localhost:4001";
const RSC_URL = process.env.REGISTRY_RSC_URL ?? "http://localhost:4002";
const WATCH = process.argv.includes("--watch");
// pacotes compilados que entram nos bundles: mudou o JS deles, republica em modo watch
// (o dist/ de cada componente é gerado pelo tsc dele: rode `pnpm dev` para recompilar ao salvar)
const WATCH_DIRS = [TEAMS_DIR, path.join(repo, "platform/commerce/dist"), path.join(repo, "platform/ui/dist")];

// Shared scope (singleton, como no Module Federation): o host fornece, os bundles não carregam.
// Além do React, a base do shadcn (cn + variantes): sem isso cada componente levaria ~20 KB
// só de tailwind-merge.
const SHARED: Record<string, string> = {
  react: "^19.0.0",
  "react/jsx-runtime": "^19.0.0",
  clsx: "^2.1.0",
  "tailwind-merge": "^3.0.0",
  "class-variance-authority": "^0.7.0",
  // API do motor para os componentes (<Remote>, dados): implementação vem do app
  "@poc/remote-api": "^0.1.0",
};
const SHARED_RE = new RegExp(
  `^(react-dom|${Object.keys(SHARED)
    .map((k) => k.replace(/[/-]/g, "\\$&"))
    .join("|")})(/.*)?$`,
);
// CSS de cada componente: Tailwind v4 + tema shadcn do design system
const UI_THEME = req.resolve("@poc/ui/theme.css");
const TW_TMP = path.join(root, ".tw");
const TW_CLI = path.join(path.dirname(req.resolve("@tailwindcss/cli/package.json")), "dist/index.mjs");
const MANIFEST_TTL_MS = 7 * 24 * 3600 * 1000;
// Fotos do catálogo: servidas pelo próprio registry (CDN), não pelos apps.
const MEDIA_URL = `${PUBLIC_URL}/media`;
// constante injetada em todos os bundles (server, client e rsc) — ver platform/commerce/src/media.ts
const DEFINE = { "process.env.NODE_ENV": '"production"', __MFE_MEDIA_URL__: JSON.stringify(MEDIA_URL) };

type RemoteDef = {
  /** time dono (pasta teams/<time>) */
  team: string;
  version: string;
  kind: RemoteKind;
  hydrate: HydrateMode;
  entry: string;
  style: string | null;
  preview: ComponentPreview | null;
  /** outros componentes de que este depende como pacote (regra embutida no bundle) */
  deps: string[];
  /** filhos renderizados por <Remote> (nome → faixa) */
  uses: Record<string, string>;
  /** dados de outros times que consome */
  requires: Record<string, DataRequirement>;
  /** dados que oferece: contrato → { version, loader (arquivo compilado no pacote) } */
  provides: Record<string, { version: number; loader: string }>;
  events: { emits?: string[]; listens?: string[] };
  pkgDir: string;
};

/** Estado do registry (não assinado): todas as versões publicadas de cada componente. */
type RegistryIndex = {
  components: Record<string, Record<string, VersionEntry>>;
  /** dono de cada nome de componente: o primeiro time que publicou; outro time não pode usar o nome */
  owners?: Record<string, string>;
  /** props de exemplo para a tela de versões (do package.json atual de cada componente) */
  previews?: Record<string, ComponentPreview>;
};

const sri = (buf: Buffer) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const shortHash = (buf: Buffer) => createHash("sha256").update(buf).digest("hex").slice(0, 12);

// No cliente, "import React from 'react'" vira leitura de globalThis.__MFE_SHARED__.
const sharedScopePlugin: esbuild.Plugin = {
  name: "shared-scope",
  setup(b) {
    b.onResolve({ filter: SHARED_RE }, (a) => ({ path: a.path, namespace: "shared" }));
    b.onLoad({ filter: /.*/, namespace: "shared" }, (a) => ({
      loader: "js",
      contents: `const s = globalThis.__MFE_SHARED__;
if (!s || !s[${JSON.stringify(a.path)}]) throw new Error("[mfe] shared module ausente: ${a.path}");
module.exports = s[${JSON.stringify(a.path)}];`,
    }));
  },
};

// Build RSC: qualquer import de um arquivo "use client" vira uma referência de cliente
// (registerClientReference). O id é o NOME do componente no manifesto — é assim que o
// host sabe qual bundle publicado (assinado + SRI) carregar para cada referência, na versão
// que ele escolheu para aquele componente.
function useClientPlugin(clientIdsByPath: Map<string, string>, refs: Set<string>): esbuild.Plugin {
  return {
    name: "use-client-references",
    setup(b) {
      b.onLoad({ filter: /\.[jt]sx?$/ }, async (a) => {
        const src = readFileSync(a.path, "utf8");
        if (!/^\s*["']use client["']/.test(src)) return undefined;
        const id = clientIdsByPath.get(a.path);
        if (!id) throw new Error(`${path.relative(repo, a.path)} é "use client" mas não é a entrada de nenhum componente publicado`);
        refs.add(id);
        return {
          loader: "js",
          contents: `import { registerClientReference } from "react-server-dom-webpack/server";
export default registerClientReference(function () {
  throw new Error("${id} é um componente de cliente e não pode ser chamado no servidor");
}, ${JSON.stringify(id)}, "default");`,
        };
      });
    },
  };
}

// arquivos-fonte que entraram no bundle (o remote + o JS do design system que ele usa)
function sourcesOf(metafile: esbuild.Metafile) {
  return Object.keys(metafile.inputs)
    .filter((f) => !f.includes("node_modules") && !f.includes(":") && /\.[jt]sx?$/.test(f))
    .map((f) => path.resolve(repo, f));
}

async function bundleRsc(entry: string, clientIdsByPath: Map<string, string>) {
  const refs = new Set<string>();
  const r = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    jsx: "automatic",
    format: "esm",
    platform: "node",
    conditions: ["react-server"],
    external: ["react", "react/jsx-runtime", "react-server-dom-webpack/server"],
    define: { __MFE_MEDIA_URL__: DEFINE.__MFE_MEDIA_URL__ },
    plugins: [useClientPlugin(clientIdsByPath, refs)],
    metafile: true,
    absWorkingDir: repo,
  });
  return { code: Buffer.from(r.outputFiles[0]!.contents), clientRefs: [...refs].sort(), inputs: sourcesOf(r.metafile) };
}

/** Loader de dados do dono: módulo Node que o servidor do registry executa (não vai ao app). */
async function bundleLoader(entry: string) {
  const r = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    define: { __MFE_MEDIA_URL__: DEFINE.__MFE_MEDIA_URL__ },
    absWorkingDir: repo,
  });
  return Buffer.from(r.outputFiles[0]!.contents);
}

async function bundle(entry: string, target: "server" | "client") {
  const common: esbuild.BuildOptions = {
    entryPoints: [entry],
    bundle: true,
    write: false,
    jsx: "automatic",
    minify: true,
    legalComments: "none",
    define: DEFINE,
    metafile: true,
    absWorkingDir: repo,
  };
  const r =
    target === "server"
      ? await esbuild.build({
          ...common,
          format: "cjs",
          platform: "neutral",
          // neutral não lê main/module por padrão; pacotes sem "exports" precisam
          mainFields: ["module", "main"],
          external: Object.keys(SHARED),
        })
      : await esbuild.build({ ...common, format: "esm", platform: "browser", plugins: [sharedScopePlugin] });
  return { code: Buffer.from(r.outputFiles![0]!.contents), inputs: sourcesOf(r.metafile!) };
}

/**
 * Gera o CSS do componente com Tailwind v4: só utilitários das classes que aparecem no código
 * que entrou no bundle dele. Sem preflight e sem valores de tema — esses são do host (tokens.css);
 * aqui entra só o mapeamento do shadcn (theme.css). O `style` do remote (opcional) vem junto.
 * Contrato: o componente embrulha a saída em `<div data-remote-root="<nome>" style="display:contents">`.
 */
function buildCss(name: string, sources: string[], extraCss: string | null) {
  // pasta limpa por componente: o CSS precisa sair idêntico a cada publicação (a versão é imutável),
  // então nada de sobra de outro componente pode estar ao alcance do Tailwind
  const dir = path.join(TW_TMP, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const input = path.join(dir, "input.css");
  const rel = (f: string) => JSON.stringify(path.relative(dir, f).split(path.sep).join("/"));
  writeFileSync(
    input,
    [
      "@layer theme, base, components, utilities;",
      '@import "tailwindcss/theme.css" layer(theme);',
      `@import ${rel(UI_THEME)};`,
      ...(extraCss ? [`@import ${rel(extraCss)};`] : []),
      // Isolamento: host e remotes usam os MESMOS nomes de classe (.grid-cols-2...). Sem escopo, o
      // CSS de um remote carregado depois sobrescreve variantes responsivas do host ou de outro remote.
      // @scope "donut": vale só dentro da raiz deste componente e para na raiz de outro remote aninhado;
      // pela proximidade de escopo, vence as regras globais do host nos próprios elementos.
      // source(none): sem detecção automática de arquivos — só entram os @source abaixo
      `@layer utilities { @scope ([data-remote-root="${name}"]) to ([data-remote-root]) { @tailwind utilities source(none); } }`,
      ...sources.map((f) => `@source ${rel(f)};`),
    ].join("\n"),
  );
  const out = path.join(dir, "output.css");
  execFileSync(process.execPath, [TW_CLI, "-i", input, "-o", out, "--minify"], { cwd: dir, stdio: "pipe" });
  return readFileSync(out);
}

function discoverTeams(): Record<string, TeamInfo> {
  const teams: Record<string, TeamInfo> = {};
  for (const dir of readdirSync(TEAMS_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const file = path.join(TEAMS_DIR, dir.name, "team.json");
    if (!existsSync(file)) continue;
    const t = JSON.parse(readFileSync(file, "utf8")) as Partial<TeamInfo> & { name?: string };
    if (t.name !== dir.name) throw new Error(`teams/${dir.name}/team.json: "name" precisa ser "${dir.name}"`);
    teams[dir.name] = { description: t.description, contracts: t.contracts ?? [], events: t.events ?? [] };
  }
  // um prefixo de contrato / um evento pertence a um time só
  const seen = new Map<string, string>();
  for (const [team, t] of Object.entries(teams)) {
    for (const key of [...t.contracts.map((c) => `contrato ${c}`), ...t.events.map((e) => `evento ${e}`)]) {
      if (seen.has(key)) throw new Error(`${key} declarado por dois times: ${seen.get(key)} e ${team}`);
      seen.set(key, team);
    }
  }
  return teams;
}

function discoverRemotes(teams: Record<string, TeamInfo>): Record<string, RemoteDef> {
  const config: Record<string, RemoteDef> = {};
  for (const team of Object.keys(teams)) {
    const compDir = path.join(TEAMS_DIR, team, "components");
    if (!existsSync(compDir)) continue;
    for (const dir of readdirSync(compDir, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const pkgDir = path.join(compDir, dir.name);
      const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8")) as {
        name: string;
        version: string;
        main?: string;
        style?: string;
        dependencies?: Record<string, string>;
        mfe?: {
          kind?: RemoteKind;
          hydrate?: HydrateMode;
          preview?: ComponentPreview;
          uses?: Record<string, string>;
          requires?: Record<string, DataRequirement>;
          provides?: Record<string, { version: number; loader: string }>;
          events?: { emits?: string[]; listens?: string[] };
        };
      };
      if (!pkg.mfe) continue;
      // o escopo npm é o espaço de nome do time: @produto/... só dentro de teams/produto
      if (!pkg.name.startsWith(`@${team}/`)) throw new Error(`${pkg.name} está em teams/${team}: o pacote precisa ser @${team}/<nome>`);
      const name = pkg.name.slice(team.length + 2);
      if (!COMPONENT_NAME_RE.test(name)) throw new Error(`nome inválido em ${pkg.name}`);
      if (config[name]) throw new Error(`componente "${name}" existe em dois times: ${config[name].team} e ${team}`);
      if (!VERSION_RE.test(pkg.version)) throw new Error(`${pkg.name}: versão inválida "${pkg.version}"`);
      config[name] = {
        team,
        version: pkg.version,
        kind: pkg.mfe.kind ?? "island",
        hydrate: pkg.mfe.hydrate ?? false,
        // o JS compilado do pacote (dist/): é o mesmo que outro time importa pelo npm
        entry: realpathSync(path.join(pkgDir, pkg.main ?? "dist/index.js")),
        style: pkg.style ? realpathSync(path.join(pkgDir, pkg.style)) : null,
        preview: parsePreview(pkg.name, pkg.mfe.preview),
        // dependências que são componentes de algum time (camadas embutidas no bundle)
        deps: Object.keys(pkg.dependencies ?? {}),
        uses: pkg.mfe.uses ?? {},
        requires: pkg.mfe.requires ?? {},
        provides: pkg.mfe.provides ?? {},
        events: pkg.mfe.events ?? {},
        pkgDir,
      };
      for (const [child, range] of Object.entries(config[name]!.uses)) {
        if (!COMPONENT_NAME_RE.test(child)) throw new Error(`${pkg.name}: mfe.uses com nome inválido "${child}"`);
        satisfies("0.0.0", range); // valida o formato da faixa (lança se inválida)
      }
      for (const [contract, p] of Object.entries(config[name]!.provides)) {
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(contract)) throw new Error(`${pkg.name}: contrato inválido "${contract}" (use dominio.assunto)`);
        if (!Number.isInteger(p.version) || p.version < 1) throw new Error(`${pkg.name}: ${contract} precisa de version inteira >= 1`);
        const prefix = contract.split(".")[0]!;
        if (!teams[team]!.contracts.includes(prefix)) {
          throw new Error(`${pkg.name} oferece ${contract}, mas o prefixo "${prefix}" não é do time ${team} (team.json → contracts)`);
        }
      }
      const allEvents = new Set(Object.values(teams).flatMap((t) => t.events));
      for (const ev of [...(pkg.mfe.events?.emits ?? []), ...(pkg.mfe.events?.listens ?? [])]) {
        if (!allEvents.has(ev)) throw new Error(`${pkg.name} usa o evento "${ev}", que nenhum time define (team.json → events)`);
      }
    }
  }
  // deps → só as que são pacotes de componentes (escopo de time)
  const byPkg = new Map(Object.entries(config).map(([n, d]) => [`@${d.team}/${n}`, n]));
  for (const d of Object.values(config)) d.deps = d.deps.map((x) => byPkg.get(x)).filter((x): x is string => Boolean(x));
  return config;
}

function parsePreview(pkgName: string, raw: unknown): ComponentPreview | null {
  if (raw == null) return null;
  const p = raw as Partial<ComponentPreview>;
  if (!p.props || typeof p.props !== "object" || Array.isArray(p.props)) throw new Error(`${pkgName}: mfe.preview.props precisa ser um objeto`);
  if (p.width !== undefined && !(Number.isFinite(p.width) && p.width > 0)) throw new Error(`${pkgName}: mfe.preview.width inválido`);
  return { props: p.props, ...(p.width ? { width: p.width } : {}) };
}

function readIndex(): RegistryIndex {
  if (!existsSync(INDEX_FILE)) return { components: {} };
  return JSON.parse(readFileSync(INDEX_FILE, "utf8")) as RegistryIndex;
}

/** Identidade do conteúdo de uma versão (o publishedAt não conta). */
const fingerprint = (e: VersionEntry | undefined) =>
  JSON.stringify(
    e && [
      e.kind,
      e.hydrate,
      e.server?.integrity,
      e.client?.integrity,
      e.rsc?.url,
      e.css?.integrity,
      e.clientRefs,
      // declarações também são conteúdo da versão: mudou o que usa/consome/oferece → versão nova
      e.uses ?? {},
      e.requires ?? {},
      e.events ?? {},
      Object.fromEntries(Object.entries(e.provides ?? {}).map(([c, p]) => [c, [p.version, p.url]])),
    ],
  );

/** Quais partes de uma versão mudaram (para a mensagem de erro). */
function diffOf(a: VersionEntry, b: VersionEntry) {
  const parts = {
    kind: [a.kind, b.kind],
    hydrate: [a.hydrate, b.hydrate],
    server: [a.server?.integrity, b.server?.integrity],
    client: [a.client?.integrity, b.client?.integrity],
    rsc: [a.rsc?.url, b.rsc?.url],
    css: [a.css?.integrity, b.css?.integrity],
    clientRefs: [String(a.clientRefs), String(b.clientRefs)],
  };
  return Object.entries(parts)
    .filter(([, [x, y]]) => x !== y)
    .map(([k]) => k)
    .join(", ");
}

/**
 * Chave que assina o manifesto e o webhook. Ordem: REGISTRY_PRIVATE_KEY do .env (PKCS#8 DER em
 * base64 — na POC vem do .env.example, chave só de desenvolvimento) ou keys/registry.key (pnpm keys).
 * Em produção a chave vem de um cofre (KMS / secret do CI), nunca do repositório.
 */
function signingKey(): KeyObject {
  const fromEnv = process.env.REGISTRY_PRIVATE_KEY?.trim();
  if (fromEnv) return createPrivateKey({ key: Buffer.from(fromEnv, "base64"), format: "der", type: "pkcs8" });
  const file = path.join(root, "keys/registry.key");
  if (existsSync(file)) return createPrivateKey(readFileSync(file));
  throw new Error("sem chave de assinatura: copie .env.example para .env ou rode `pnpm keys`");
}

/** Gera os artefatos de UMA versão (arquivos com hash no nome: nunca sobrescreve outro conteúdo). */
async function buildVersion(
  name: string,
  def: RemoteDef,
  clientIdsByPath: Map<string, string>,
  now: number,
  versionOf: (dep: string) => string | undefined,
) {
  const outDir = path.join(PUBLIC_DIR, "c", name);
  mkdirSync(outDir, { recursive: true });
  const entry: VersionEntry = {
    version: def.version,
    kind: def.kind,
    hydrate: def.hydrate,
    publishedAt: now,
    ...(Object.keys(def.uses).length ? { uses: def.uses } : {}),
    ...(Object.keys(def.requires).length ? { requires: def.requires } : {}),
    ...(def.events.emits?.length || def.events.listens?.length ? { events: def.events } : {}),
  };
  // loaders de dados que este time oferece: rodam no servidor do registry (com os segredos dele)
  for (const [contract, p] of Object.entries(def.provides)) {
    const code = await bundleLoader(realpathSync(path.join(def.pkgDir, p.loader)));
    const file = `${def.version}-${shortHash(code)}`;
    mkdirSync(path.join(RSC_DIR, "data", contract), { recursive: true });
    writeFileSync(path.join(RSC_DIR, "data", contract, file + ".mjs"), code);
    entry.provides = { ...entry.provides, [contract]: { version: p.version, url: `${RSC_URL}/data/${contract}/${file}`, size: code.length } };
  }
  const write = (file: string, buf: Buffer) => writeFileSync(path.join(outDir, file), buf);
  // regra de outros componentes que entra no bundle (referência de cliente de um RSC não entra:
  // o app a resolve na versão que ele escolheu)
  const withEmbeds = (e: VersionEntry) => {
    const embeds = Object.fromEntries(
      def.deps
        .filter((d) => !(e.clientRefs ?? []).includes(d))
        .map((d) => [d, versionOf(d)] as const)
        .filter((pair): pair is readonly [string, string] => Boolean(pair[1])),
    );
    return Object.keys(embeds).length ? { ...e, embeds } : e;
  };

  // Estilo também é runtime: CSS gerado na publicação, artefato imutável + SRI no manifesto.
  const publishCss = (sources: string[]) => {
    // um RSC não leva as classes dos componentes de cliente que referencia (eles têm CSS próprio)
    const own = sources.filter((f) => f === def.entry || !clientIdsByPath.has(f));
    const css = buildCss(name, own, def.style);
    const file = `${def.version}-${shortHash(css)}.css`;
    write(file, css);
    entry.css = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity: sri(css), size: css.length };
  };

  if (def.kind === "rsc") {
    const { code, clientRefs, inputs } = await bundleRsc(def.entry, clientIdsByPath);
    publishCss(inputs);
    const file = `${def.version}-${shortHash(code)}`;
    mkdirSync(path.join(RSC_DIR, name), { recursive: true });
    writeFileSync(path.join(RSC_DIR, name, file + ".mjs"), code);
    // A URL fixa a versão exata do código RSC → o manifesto assinado decide o que roda.
    entry.rsc = { url: `${RSC_URL}/rsc/${name}/${file}`, size: code.length };
    entry.clientRefs = clientRefs;
    return withEmbeds(entry);
  }

  const { code: server, inputs } = await bundle(def.entry, "server");
  // componente pronto de outro time não entra no bundle: vai por <Remote> (baixado uma vez,
  // na versão que o app escolher). Embutir só vale para as camadas core/sdk/view.
  const embedded = inputs.find((f) => f !== def.entry && clientIdsByPath.has(f));
  if (embedded) {
    const other = clientIdsByPath.get(embedded)!;
    throw new Error(`${name} embute o componente ${other} inteiro no bundle. Use <Remote name="${other}"> e declare em mfe.uses.`);
  }
  publishCss(inputs);
  const sFile = `${def.version}-${shortHash(server)}.server.cjs`;
  write(sFile, server);
  entry.server = { url: `${PUBLIC_URL}/c/${name}/${sFile}`, integrity: sri(server), size: server.length };

  if (def.hydrate || def.kind === "client") {
    const { code: client } = await bundle(def.entry, "client");
    const cFile = `${def.version}-${shortHash(client)}.client.mjs`;
    write(cFile, client);
    entry.client = { url: `${PUBLIC_URL}/c/${name}/${cFile}`, integrity: sri(client), size: client.length };
  }
  return withEmbeds(entry);
}

async function publishAll() {
  const teams = discoverTeams();
  if (ONLY_TEAM && !teams[ONLY_TEAM]) throw new Error(`time "${ONLY_TEAM}" não existe (teams/<time>/team.json)`);
  const config = discoverRemotes(teams);
  const clientIdsByPath = new Map(Object.entries(config).map(([n, d]) => [d.entry, n]));
  const index = readIndex();
  const now = Date.now();
  const published: string[] = [];
  const previews = (index.previews ??= {});
  let previewsChanged = false;
  for (const [name, def] of Object.entries(config)) {
    if (ONLY_TEAM && def.team !== ONLY_TEAM) continue;
    const next = def.preview ?? undefined;
    if (JSON.stringify(previews[name]) === JSON.stringify(next)) continue;
    if (next) previews[name] = next;
    else delete previews[name];
    previewsChanged = true;
  }

  const owners = (index.owners ??= {});
  for (const [name, def] of Object.entries(config)) {
    if (ONLY_TEAM && def.team !== ONLY_TEAM) continue; // outro time publica pelo CI dele
    // o nome é do time que publicou primeiro; outro time não pode publicar por cima
    if (owners[name] && owners[name] !== def.team) {
      throw new Error(`o componente "${name}" pertence ao time ${owners[name]}; o time ${def.team} não pode publicá-lo`);
    }
    owners[name] = def.team;
    const built = await buildVersion(name, def, clientIdsByPath, now, (dep) => config[dep]?.version);
    const versions = (index.components[name] ??= {});
    const prev = versions[def.version];
    if (prev && fingerprint(prev) === fingerprint(built)) continue; // nada mudou nesta versão
    if (prev && !WATCH) {
      throw new Error(
        `${name}@${def.version} já foi publicada com outro conteúdo (${diffOf(prev, built)}). ` +
          `Versões publicadas são imutáveis: suba a versão no package.json de ${name} (time ${def.team}).`,
      );
    }
    if (prev) console.warn(`[registry] modo watch: ${name}@${def.version} substituída (em produção isso é recusado)`);
    versions[def.version] = prev ? { ...built, publishedAt: prev.publishedAt } : built;
    published.push(`${name}@${def.version}`);
  }

  validateDeclarations(index, new Set(published));

  // referências de cliente usadas por um RSC precisam ter bundle de cliente em TODAS as versões
  for (const [name, versions] of Object.entries(index.components)) {
    for (const e of Object.values(versions)) {
      for (const ref of e.clientRefs ?? []) {
        const refVersions = Object.values(index.components[ref] ?? {});
        if (!refVersions.length || refVersions.some((v) => !v.client)) {
          throw new Error(`${name}@${e.version} usa "${ref}", que precisa de bundle de cliente em todas as versões`);
        }
      }
    }
  }

  // manifesto de cliente do React (formato do react-server-dom-webpack): id = nome do componente
  const rscClientManifest: Record<string, { id: string; chunks: string[]; name: string }> = {};
  for (const [name, versions] of Object.entries(index.components)) {
    if (!Object.values(versions).some((v) => v.client)) continue;
    rscClientManifest[name] = { id: name, chunks: [], name: "default" };
    rscClientManifest[`${name}#default`] = { id: name, chunks: [], name: "default" };
  }
  mkdirSync(RSC_DIR, { recursive: true });
  writeFileSync(path.join(RSC_DIR, "client-manifest.json"), JSON.stringify(rscClientManifest));
  mkdirSync(PUBLIC_DIR, { recursive: true });
  writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + "\n");

  const manifestFile = path.join(PUBLIC_DIR, "manifest.json");
  const previous = existsSync(manifestFile)
    ? (JSON.parse((JSON.parse(readFileSync(manifestFile, "utf8")) as SignedManifest).payload) as Manifest)
    : null;
  const ownersChanged = JSON.stringify(previous?.teams) !== JSON.stringify(teams) ||
    Object.entries(owners).some(([n, t]) => previous?.components[n]?.owner !== t);
  if (previous && !published.length && !previewsChanged && !ownersChanged) {
    console.log(`[registry] nada novo para publicar (manifesto de ${new Date(previous.issuedAt).toLocaleTimeString()} mantido)`);
    return;
  }

  const manifest: Manifest = {
    schema: 2,
    registry: PUBLIC_URL,
    issuedAt: now,
    expiresAt: now + MANIFEST_TTL_MS,
    shared: SHARED,
    teams,
    components: Object.fromEntries(
      Object.entries(index.components).map(([name, versions]) => [
        name,
        {
          ...(owners[name] ? { owner: owners[name] } : {}),
          latest: latestOf(Object.keys(versions)),
          versions,
          ...(previews[name] ? { preview: previews[name] } : {}),
        },
      ]),
    ),
  };
  const payload = JSON.stringify(manifest);
  const key = signingKey();
  const signature = sign(null, Buffer.from(payload), key).toString("base64");
  writeFileSync(manifestFile, JSON.stringify({ payload, signature } satisfies SignedManifest));

  const summary = Object.entries(manifest.components)
    .map(([n, c]) => `${c.owner ?? "?"}/${n} ${Object.keys(c.versions).length} versão(ões), mais recente ${c.latest}`)
    .join(" | ");
  console.log(`[registry] manifesto assinado ${new Date(now).toLocaleTimeString()} → ${summary}`);
  if (published.length) console.log(`[registry] publicado agora: ${published.join(", ")}`);

  // hosts que usam "sempre a mais recente" precisam invalidar o cache desses componentes
  const changed = Object.keys(manifest.components).filter(
    (n) => JSON.stringify(previous?.components[n]) !== JSON.stringify(manifest.components[n]),
  );
  if (previous && changed.length) await notifyHosts(key, now, changed);
}

/**
 * Confere as declarações de todas as versões (a nova inclusive) antes de gravar o índice:
 * filhos e contratos precisam existir, faixas precisam ser atendíveis e o grafo de componentes
 * (uses + referências de RSC, somando todas as versões, porque o app pode misturá-las) não pode
 * ter ciclo. Qualquer falha recusa a publicação inteira.
 */
function validateDeclarations(index: RegistryIndex, publishedNow: Set<string>) {
  const all = Object.entries(index.components);
  const edges: Record<string, string[]> = {};
  for (const [name, versions] of all) {
    const out = new Set<string>();
    for (const e of Object.values(versions)) {
      // versões já publicadas não mudam (e algumas são de antes das declarações): só contam no grafo
      const isNew = publishedNow.has(`${name}@${e.version}`);
      for (const ref of e.clientRefs ?? []) out.add(ref);
      for (const child of Object.keys(e.uses ?? {})) out.add(child);
      if (!isNew) continue;
      for (const [child, range] of Object.entries(e.uses ?? {})) {
        const childVersions = Object.values(index.components[child] ?? {});
        const fit = childVersions.filter((c) => satisfies(c.version, range));
        if (!fit.length) throw new Error(`${name}@${e.version} usa ${child} ${range}, mas nenhuma versão publicada de ${child} atende`);
        const needsClient = e.kind === "client" || Boolean(e.hydrate);
        const bad = fit.find((c) => (e.kind !== "rsc" && !c.server) || ((needsClient || e.kind === "rsc") && !c.client));
        if (bad) {
          throw new Error(`${name}@${e.version} usa ${child}@${bad.version}, que não tem o bundle que ${name} precisa (servidor e cliente)`);
        }
      }
      for (const ref of e.clientRefs ?? []) {
        if (!e.uses?.[ref]) throw new Error(`${name}@${e.version} renderiza ${ref} sem declarar em mfe.uses`);
      }
      for (const [contract, req] of Object.entries(e.requires ?? {})) {
        const offered = all.some(([, vs]) => Object.values(vs).some((v) => v.provides?.[contract]?.version === req.version));
        if (!offered) throw new Error(`${name}@${e.version} consome ${contract}@${req.version}, que nenhum componente oferece`);
      }
    }
    edges[name] = [...out];
  }
  const cycle = findCycle(edges);
  if (cycle) {
    throw new Error(`dependência circular entre componentes: ${cycle.join(" → ")}. Um componente não pode renderizar (direta ou indiretamente) a si mesmo.`);
  }
}

// Webhook de publicação: avisa os micro front-ends para invalidar o cache (`use cache`)
// dos componentes que mudaram. Corpo assinado com a mesma chave do manifesto.
const WEBHOOKS = (process.env.REGISTRY_WEBHOOKS ?? "http://localhost:3000/api/remote-revalidate").split(",").filter(Boolean);
async function notifyHosts(key: KeyObject, issuedAt: number, changed: string[]) {
  const body = JSON.stringify({ issuedAt, changed });
  const signature = sign(null, Buffer.from(body), key).toString("base64");
  await Promise.all(
    WEBHOOKS.map(async (url) => {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-registry-signature": signature },
          body,
          signal: AbortSignal.timeout(3000),
        });
        console.log(`[registry] webhook ${url} → ${r.status} (${changed.join(", ")})`);
      } catch (e) {
        const err = e as Error & { cause?: { code?: string } };
        console.log(`[registry] webhook ${url} indisponível (${err.cause?.code ?? err.message})`);
      }
    }),
  );
}

await publishAll();

if (WATCH) {
  // Builds serializados (nunca 2 em paralelo).
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  let pending = false;
  const run = async (): Promise<void> => {
    if (running) return void (pending = true);
    running = true;
    try {
      await publishAll();
    } catch (e) {
      console.error("[registry] publicação falhou:", e);
    } finally {
      running = false;
      if (pending) {
        pending = false;
        void run();
      }
    }
  };
  // Polling de mtime: funciona em qualquer ambiente (fs.watch/FSEvents pode não emitir
  // eventos em sandbox, container ou volume de rede).
  const snapshot = () => {
    const files: string[] = [];
    const walk = (d: string) => {
      if (!existsSync(d)) return;
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.name === "node_modules") continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else files.push(p);
      }
    };
    WATCH_DIRS.forEach(walk);
    return files.map((f) => `${f}:${statSync(f).mtimeMs}`).join("|");
  };
  let last = snapshot();
  setInterval(() => {
    const now = snapshot();
    if (now !== last) {
      last = now;
      clearTimeout(timer);
      timer = setTimeout(() => void run(), 150);
    }
  }, 400);
  console.log("[registry] observando teams/ e os pacotes compilados — salve para publicar");
}
