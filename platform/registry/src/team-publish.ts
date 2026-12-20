// Publicação de UM time, no ambiente DELE (o que o CI de cada time roda):
//   node dist/team-publish.js --team produto      (ou --all: um processo por time)
// Compila os componentes de teams/<time>/components em artefatos imutáveis e endereçados por
// conteúdo, assina o manifesto do time com a CHAVE DO TIME e grava no armazenamento do time
// (storage/teams/<time>, simulando a CDN do time). Antes de gravar, pergunta ao hub se o
// catálogo global continua válido (POST /validate); depois, avisa o hub (POST /hooks/published),
// que puxa a versão nova. O hub nunca compila código de time.
//   *.server.cjs -> avaliado no Node do app (SSR) dentro de um vm com require allowlist
//   *.client.mjs -> carregado no browser, verificado por SRI e hidratado
//   *.css        -> utilitários Tailwind só das classes que o componente usa
//   rsc/*.mjs    -> executado pelo servidor do time (RSC e loaders de dados)
//   *.native.js  -> app mobile (Expo/React Native): view `.native` + as mesmas camadas da web, OTA
// Versões: o índice do time guarda TODAS as versões já publicadas; publicar de novo a mesma
// versão com outro conteúdo é recusado (suba a versão no package.json).
import * as esbuild from "esbuild";
import { createHash, createPrivateKey, sign, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fingerprint, diffOf } from "./rules.js";
import { restoreTeamSeed, STORAGE_DIR } from "./seed.js";
import { detectRemoteUses } from "./remote-uses.js";
import { createRequire } from "node:module";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  COMPONENT_NAME_RE,
  VERSION_RE,
  latestOf,
  satisfies,
  type ComponentPreview,
  type DataRequirement,
  type HydrateMode,
  type Manifest,
  type RemoteKind,
  type ScreenInfo,
  type SignedManifest,
  type TeamInfo,
  type VersionEntry,
} from "@poc/remote-runtime/manifest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
const req = createRequire(import.meta.url);
// Caminhos comparados entre si (entrada do componente × arquivos que o esbuild leu): no Windows o
// mesmo arquivo pode vir como E:\x ou e:\x — normaliza (o sistema de arquivos não diferencia caixa).
const norm = (p: string) => (process.platform === "win32" ? path.normalize(p).toLowerCase() : p);

// Cada time tem uma pasta teams/<time>/ com team.json (o que é dele) e components/<nome>/ (os
// pacotes que publica, com versão e modo de consumo no campo "mfe"). O registry descobre e publica.
// --team <time> publica só aquele time (como faria o CI do repositório dele).
const TEAMS_DIR = path.join(repo, "teams");
const WATCH = process.argv.includes("--watch");

// --all: um processo por time (cada um com o .env e a chave do seu time), em sequência
if (process.argv.includes("--all")) {
  const extra = WATCH ? ["--watch"] : [];
  const teamsList = readdirSync(TEAMS_DIR).filter((t) => existsSync(path.join(TEAMS_DIR, t, "team.json")));
  if (WATCH) {
    const { spawn } = await import("node:child_process");
    for (const t of teamsList) spawn(process.execPath, [fileURLToPath(import.meta.url), "--team", t, ...extra], { stdio: "inherit" });
    await new Promise(() => {}); // os filhos seguem observando
  }
  for (const t of teamsList) execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--team", t], { stdio: "inherit" });
  process.exit(0);
}

const TEAM = (() => {
  const i = process.argv.indexOf("--team");
  const t = i === -1 ? undefined : process.argv[i + 1];
  if (!t) throw new Error("use --team <time> (ou --all)");
  return t;
})();
// o ambiente do time: chave privada dele, a URL do registry dele e o hub
const TEAM_ENV = path.join(TEAMS_DIR, TEAM, ".env");
if (existsSync(TEAM_ENV)) process.loadEnvFile(TEAM_ENV);
const STORAGE = path.join(STORAGE_DIR, "teams", TEAM); // simula o armazenamento/CDN do time
const PUBLIC_DIR = path.join(STORAGE, "public"); // servido pelo servidor do time
const RSC_DIR = path.join(STORAGE, "rsc"); // código que só o servidor do time executa
const INDEX_FILE = path.join(STORAGE, "index.json");
// clone novo: começa com as versões já publicadas (histórico versionado em seed/)
const RESTORED = restoreTeamSeed(TEAM);
const PUBLIC_URL = process.env.TEAM_REGISTRY_URL ?? "";
if (!PUBLIC_URL) throw new Error(`teams/${TEAM}/.env sem TEAM_REGISTRY_URL (copie o .env.example)`);
const RSC_URL = PUBLIC_URL; // o mesmo servidor do time serve arquivos, RSC e loaders
const HUB_URL = (process.env.HUB_URL ?? "http://localhost:4001").replace(/\/$/, "");
// pacotes compilados que entram nos bundles: mudou o JS deles, republica em modo watch
// (o dist/ de cada componente é gerado pelo tsc dele: rode `pnpm dev` para recompilar ao salvar)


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
const MEDIA_URL = `${HUB_URL}/media`;
// constante injetada em todos os bundles (server, client e rsc) — ver platform/commerce/src/media.ts
// API dos backends (na POC, a API mock): vai para os bundles como a URL das fotos
const API_URL = (process.env.MOCK_API_URL ?? "http://localhost:4500").replace(/\/$/, "");
const DEFINE = {
  "process.env.NODE_ENV": '"production"',
  __MFE_MEDIA_URL__: JSON.stringify(MEDIA_URL),
  __MFE_API_URL__: JSON.stringify(API_URL),
};

type RemoteDef = {
  /** time dono (pasta teams/<time>) */
  team: string;
  version: string;
  kind: RemoteKind;
  hydrate: HydrateMode;
  entry: string;
  style: string | null;
  /** esqueleto de carregamento (mfe.skeleton: JS compilado de um componente só visual) */
  skeleton: string | null;
  /** tela do app mobile (mfe.screen) */
  screen: ScreenInfo | null;
  /** mfe.platforms: ["native"] — só o app mobile (sem bundles web) */
  nativeOnly: boolean;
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

// Shared scope do app MOBILE (Expo): o app fornece estes módulos (singleton) e o bundle nativo
// não os carrega. O design system nativo (@poc/ui-native) e os tokens também são do app: um tema
// só para todos os componentes, como o tokens.css na web.
const NATIVE_SHARED = ["react", "react/jsx-runtime", "react-native", "@poc/ui-native", "@poc/tokens", "@poc/remote-api"];
const NATIVE_SHARED_RE = new RegExp(`^(${NATIVE_SHARED.map((k) => k.replace(/[/-]/g, "\\$&")).join("|")})(/.*)?$`);
// o que é só da web e não pode entrar no bundle nativo (DOM, shadcn, ícones svg do browser)
const WEB_ONLY_RE = /node_modules[\\/](react-dom|lucide-react|@radix-ui|tailwind-merge|class-variance-authority)[\\/]|platform[\\/]ui[\\/]/;

// Resolução por plataforma (como o Metro): `./x.js` vira `./x.native.js` quando o arquivo existe.
// Vale para o componente e para as camadas de outros times que ele embute (ex.: o sdk do carrinho).
const nativePlatformPlugin: esbuild.Plugin = {
  name: "native-platform",
  setup(b) {
    b.onResolve({ filter: NATIVE_SHARED_RE }, (a) => ({ path: a.path, external: true }));
    b.onResolve({ filter: /^\.\.?\// }, (a) => {
      if (/\.native\.[jt]sx?$/.test(a.path)) return undefined;
      const base = path.resolve(a.resolveDir, a.path).replace(/\.(m?js|jsx|tsx?)$/, "");
      for (const ext of [".native.js", ".native.tsx", ".native.ts"]) {
        if (existsSync(base + ext)) return { path: base + ext };
      }
      return undefined;
    });
  },
};

/** Bundle do app mobile: CommonJS que o motor nativo executa com o shared scope do app. */
async function bundleNative(name: string, entry: string) {
  const r = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    jsx: "automatic",
    format: "cjs",
    platform: "neutral",
    mainFields: ["react-native", "module", "main"],
    conditions: ["react-native"],
    // Hermes (motor JS do React Native)
    target: "es2019",
    minify: true,
    legalComments: "none",
    define: DEFINE,
    plugins: [nativePlatformPlugin],
    metafile: true,
    absWorkingDir: repo,
  });
  const webOnly = Object.keys(r.metafile.inputs).find((f) => WEB_ONLY_RE.test(f));
  if (webOnly) {
    throw new Error(`${name}: o bundle nativo puxou código só da web (${webOnly}). Crie a view .native.tsx com @poc/ui-native.`);
  }
  return { code: Buffer.from(r.outputFiles[0]!.contents), inputs: sourcesOf(r.metafile) };
}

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
        const id = clientIdsByPath.get(norm(a.path));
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
    .map((f) => norm(path.resolve(repo, f)));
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
    define: { __MFE_MEDIA_URL__: DEFINE.__MFE_MEDIA_URL__, __MFE_API_URL__: DEFINE.__MFE_API_URL__ },
    plugins: [useClientPlugin(clientIdsByPath, refs)],
    metafile: true,
    absWorkingDir: repo,
  });
  return { code: Buffer.from(r.outputFiles[0]!.contents), clientRefs: [...refs].sort(), inputs: sourcesOf(r.metafile) };
}

/**
 * Esqueleto do componente → HTML estático. É um componente React só visual (sem dados, sem estado):
 * roda aqui, uma vez, na publicação. Não pode ter script nem handler inline.
 */
async function renderSkeleton(name: string, file: string) {
  const r = await esbuild.build({
    entryPoints: [file],
    bundle: true,
    write: false,
    jsx: "automatic",
    format: "cjs",
    platform: "node",
    external: ["react", "react/jsx-runtime", "react-dom"],
    define: DEFINE,
    metafile: true,
    absWorkingDir: repo,
  });
  mkdirSync(TW_TMP, { recursive: true });
  const tmp = path.join(TW_TMP, `skeleton-${name}-${process.pid}.cjs`);
  writeFileSync(tmp, r.outputFiles[0]!.contents);
  try {
    delete req.cache[tmp];
    const mod = req(tmp) as { default?: ComponentType; Skeleton?: ComponentType };
    const Comp = mod.default ?? mod.Skeleton;
    if (!Comp) throw new Error(`${name}: mfe.skeleton precisa exportar um componente (default ou Skeleton)`);
    const html = renderToStaticMarkup(createElement(Comp));
    if (/<script|\son[a-z]+=/i.test(html)) throw new Error(`${name}: o esqueleto não pode ter <script> nem handlers inline`);
    return { html, inputs: sourcesOf(r.metafile) };
  } finally {
    rmSync(tmp, { force: true });
  }
}

/** Loader de dados do dono: módulo Node que o servidor do registry executa (não vai ao app). */
async function bundleLoader(entry: string) {
  const r = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    define: { __MFE_MEDIA_URL__: DEFINE.__MFE_MEDIA_URL__, __MFE_API_URL__: DEFINE.__MFE_API_URL__ },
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
          skeleton?: string;
          screen?: ScreenInfo;
          platforms?: Array<"web" | "native">;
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
        entry: norm(realpathSync(path.join(pkgDir, pkg.main ?? "dist/index.js"))),
        style: pkg.style ? realpathSync(path.join(pkgDir, pkg.style)) : null,
        skeleton: pkg.mfe.skeleton ? realpathSync(path.join(pkgDir, pkg.mfe.skeleton)) : null,
        screen: parseScreen(pkg.name, pkg.mfe.screen),
        nativeOnly: Boolean(pkg.mfe.platforms && !pkg.mfe.platforms.includes("web")),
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

function parseScreen(pkgName: string, raw: unknown): ScreenInfo | null {
  if (raw == null) return null;
  const sc = raw as Partial<ScreenInfo>;
  if (typeof sc.path !== "string" || !/^\/[a-z0-9/-]*$/.test(sc.path)) throw new Error(`${pkgName}: mfe.screen.path inválido (ex.: "/checkout")`);
  if (typeof sc.title !== "string" || !sc.title.trim()) throw new Error(`${pkgName}: mfe.screen.title é obrigatório`);
  return { path: sc.path, title: sc.title, ...(Number.isFinite(sc.order) ? { order: sc.order } : {}) };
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

/**
 * Chave do TIME: assina o manifesto do time e o aviso ao hub. O hub conhece a pública
 * (cadastro). Na POC vem do .env do time (chave de desenvolvimento); em produção, do cofre do CI.
 */
function signingKey(): KeyObject {
  const fromEnv = process.env.TEAM_PRIVATE_KEY?.trim();
  if (!fromEnv) throw new Error(`teams/${TEAM}/.env sem TEAM_PRIVATE_KEY (copie o .env.example)`);
  return createPrivateKey({ key: Buffer.from(fromEnv, "base64"), format: "der", type: "pkcs8" });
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
    ...(Object.keys(def.requires).length ? { requires: def.requires } : {}),
    ...(def.events.emits?.length || def.events.listens?.length ? { events: def.events } : {}),
    ...(def.screen ? { screen: def.screen } : {}),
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
  // Arquivos que entraram em algum bundle desta versão (web, RSC e nativo): é deles que sai o `uses`.
  const bundled = new Set<string>();
  /**
   * `uses` AUTOMÁTICO: os <Remote name> encontrados no código + as referências de cliente de um RSC.
   * Faixa = a major atual do filho no repositório (product-card 2.4.0 → ^2). `mfe.uses` no package.json
   * só sobrepõe a faixa (ou declara filhos de nome dinâmico).
   */
  const withUses = (e: VersionEntry): VersionEntry => {
    const { names, dynamic } = detectRemoteUses([...bundled], repo);
    for (const ref of e.clientRefs ?? []) names.add(ref);
    if (dynamic.length && !Object.keys(def.uses).length) {
      throw new Error(`${name}: <Remote> com nome dinâmico em ${[...new Set(dynamic)].join(", ")}. Declare os filhos possíveis em mfe.uses.`);
    }
    const uses: Record<string, string> = {};
    // ordem em que aparecem no código (estável: o esbuild lê os arquivos sempre na mesma ordem)
    for (const child of new Set([...names, ...Object.keys(def.uses)])) {
      if (child === name) throw new Error(`${name} renderiza a si mesmo por <Remote>`);
      const declared = def.uses[child];
      const current = versionOf(child);
      if (!declared && !current) throw new Error(`${name} renderiza <Remote name="${child}">, mas nenhum componente publicado se chama "${child}"`);
      uses[child] = declared ?? `^${current!.split(".")[0]}`;
    }
    return Object.keys(uses).length ? { ...e, uses } : e;
  };
  const finish = (e: VersionEntry) => withEmbeds(withUses(e));

  // Esqueleto de carregamento: HTML estático gerado aqui, artefato imutável + SRI (o CSS dele sai
  // no mesmo CSS do componente, que o app já carrega).
  const skeleton = def.skeleton ? await renderSkeleton(name, def.skeleton) : null;
  if (skeleton) {
    const json = Buffer.from(JSON.stringify({ html: skeleton.html }));
    const file = `${def.version}-${shortHash(json)}.skeleton.json`;
    write(file, json);
    entry.skeleton = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity: sri(json), size: json.length };
  }

  // App mobile: só se o componente tem a composição nativa (dist/index.native.js). Mesmas camadas
  // contracts/core/sdk; a view vem do arquivo .native. Artefato imutável + SRI, como os da web.
  const nativeEntry = def.entry.replace(/\.js$/, ".native.js");
  if (existsSync(nativeEntry)) {
    const { code, inputs } = await bundleNative(name, nativeEntry);
    inputs.forEach((f) => bundled.add(f));
    const embedded = inputs.find((f) => f !== nativeEntry && f !== def.entry && clientIdsByPath.has(f.replace(/\.native\.js$/, ".js")));
    if (embedded) throw new Error(`${name} (nativo) embute o componente ${clientIdsByPath.get(embedded.replace(/\.native\.js$/, ".js"))} inteiro. Use <Remote>.`);
    const file = `${def.version}-${shortHash(code)}.native.js`;
    write(file, code);
    entry.native = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity: sri(code), size: code.length };
  }
  if (def.nativeOnly) {
    // tela/componente só do app: nada de SSR, cliente ou CSS da web
    if (!entry.native) throw new Error(`${name}: mfe.platforms é só "native", mas não há src/index.native.tsx`);
    return finish(entry);
  }

  // Estilo também é runtime: CSS gerado na publicação, artefato imutável + SRI no manifesto.
  const publishCss = (sources: string[]) => {
    // um RSC não leva as classes dos componentes de cliente que referencia (eles têm CSS próprio)
    const own = [...sources, ...(skeleton?.inputs ?? [])].filter((f) => f === def.entry || !clientIdsByPath.has(f));
    const css = buildCss(name, own, def.style);
    const file = `${def.version}-${shortHash(css)}.css`;
    write(file, css);
    entry.css = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity: sri(css), size: css.length };
  };

  if (def.kind === "rsc") {
    const { code, clientRefs, inputs } = await bundleRsc(def.entry, clientIdsByPath);
    inputs.forEach((f) => bundled.add(f));
    publishCss(inputs);
    const file = `${def.version}-${shortHash(code)}`;
    mkdirSync(path.join(RSC_DIR, name), { recursive: true });
    writeFileSync(path.join(RSC_DIR, name, file + ".mjs"), code);
    // A URL fixa a versão exata do código RSC → o manifesto assinado decide o que roda.
    entry.rsc = { url: `${RSC_URL}/rsc/${name}/${file}`, size: code.length };
    entry.clientRefs = clientRefs;
    return finish(entry);
  }

  const { code: server, inputs } = await bundle(def.entry, "server");
  inputs.forEach((f) => bundled.add(f));
  // componente pronto de outro time não entra no bundle: vai por <Remote> (baixado uma vez,
  // na versão que o app escolher). Embutir só vale para as camadas core/sdk/view.
  const embedded = inputs.find((f) => f !== def.entry && clientIdsByPath.has(f));
  if (embedded) {
    const other = clientIdsByPath.get(embedded)!;
    throw new Error(`${name} embute o componente ${other} inteiro no bundle. Use <Remote name="${other}"> (o uses é detectado sozinho).`);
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
  return finish(entry);
}

async function publishAll() {
  const teams = discoverTeams();
  if (!teams[TEAM]) throw new Error(`time "${TEAM}" não existe (teams/<time>/team.json)`);
  const config = discoverRemotes(teams); // todos os times: mapeia pacote → componente
  const clientIdsByPath = new Map(Object.entries(config).map(([n, d]) => [d.entry, n]));
  const index = readIndex();
  const now = Date.now();
  const published: string[] = [];
  const previews = (index.previews ??= {});
  let previewsChanged = false;
  const mine = Object.entries(config).filter(([, d]) => d.team === TEAM);

  for (const [name, def] of mine) {
    const next = def.preview ?? undefined;
    if (JSON.stringify(previews[name]) === JSON.stringify(next)) continue;
    if (next) previews[name] = next;
    else delete previews[name];
    previewsChanged = true;
  }

  for (const [name, def] of mine) {
    const built = await buildVersion(name, def, clientIdsByPath, now, (dep) => config[dep]?.version);
    const versions = (index.components[name] ??= {});
    const prev = versions[def.version];
    if (prev && fingerprint(prev) === fingerprint(built)) continue; // nada mudou nesta versão
    if (prev && !WATCH) {
      throw new Error(
        `${name}@${def.version} já foi publicada com outro conteúdo (${diffOf(prev, built)}). ` +
          `Versões publicadas são imutáveis: suba a versão no package.json de ${name} (time ${TEAM}).`,
      );
    }
    if (prev) console.warn(`[${TEAM}] modo watch: ${name}@${def.version} substituída (em produção isso é recusado)`);
    versions[def.version] = prev ? { ...built, publishedAt: prev.publishedAt } : built;
    published.push(`${name}@${def.version}`);
  }

  const manifestFile = path.join(PUBLIC_DIR, "manifest.json");
  const previous = existsSync(manifestFile)
    ? (JSON.parse((JSON.parse(readFileSync(manifestFile, "utf8")) as SignedManifest).payload) as Manifest)
    : null;
  // versões restauradas do histórico também pedem manifesto novo (senão o hub não as veria)
  if (previous && !published.length && !previewsChanged && !RESTORED) {
    console.log(`[${TEAM}] nada novo para publicar (manifesto de ${new Date(previous.issuedAt).toLocaleTimeString()} mantido)`);
    return;
  }

  // manifesto do TIME: só os componentes dele, assinado com a chave dele
  const manifest: Manifest = {
    schema: 2,
    registry: PUBLIC_URL,
    team: TEAM,
    issuedAt: now,
    expiresAt: now + MANIFEST_TTL_MS,
    shared: SHARED,
    components: Object.fromEntries(
      Object.entries(index.components).map(([name, versions]) => [
        name,
        { latest: latestOf(Object.keys(versions)), versions, ...(previews[name] ? { preview: previews[name] } : {}) },
      ]),
    ),
  };
  const payload = JSON.stringify(manifest);
  const key = signingKey();
  const signature = sign(null, Buffer.from(payload), key).toString("base64");

  // 1) o hub confere o catálogo global (dono, contratos, eventos, faixas, ciclo) ANTES do deploy
  await askHub("/validate", { team: TEAM, payload, signature }, key, true);

  // 2) "deploy": grava no armazenamento do time
  const rscClientManifest: Record<string, { id: string; chunks: string[]; name: string }> = {};
  for (const name of Object.keys(config)) {
    rscClientManifest[name] = { id: name, chunks: [], name: "default" };
    rscClientManifest[`${name}#default`] = { id: name, chunks: [], name: "default" };
  }
  mkdirSync(RSC_DIR, { recursive: true });
  writeFileSync(path.join(RSC_DIR, "client-manifest.json"), JSON.stringify(rscClientManifest));
  mkdirSync(PUBLIC_DIR, { recursive: true });
  writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + "\n");
  writeFileSync(manifestFile, JSON.stringify({ payload, signature } satisfies SignedManifest));
  console.log(`[${TEAM}] manifesto do time assinado ${new Date(now).toLocaleTimeString()} → ${Object.keys(manifest.components).join(", ")}`);
  if (published.length) console.log(`[${TEAM}] publicado agora: ${published.join(", ")}`);

  // 3) avisa o hub, que puxa a versão nova (o hub também faz polling, caso o aviso se perca)
  await askHub("/hooks/published", { team: TEAM, issuedAt: now }, key, false);
}

/**
 * Conversa com o hub assinando o corpo com a chave do time. `/validate` recusado = erro (o CI
 * para); hub fora do ar = aviso (a validação global acontece quando o hub sincronizar).
 */
async function askHub(route: string, body: Record<string, unknown>, key: KeyObject, strict: boolean) {
  const raw = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetch(`${HUB_URL}${route}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-team-signature": sign(null, Buffer.from(raw), key).toString("base64") },
      body: raw,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    console.warn(`[${TEAM}] hub indisponível em ${HUB_URL}${route} (${err.cause?.code ?? err.message}): a validação global fica para a sincronização`);
    return;
  }
  const out = (await res.json().catch(() => ({}))) as { ok?: boolean; errors?: string[] };
  if (res.status === 404 && (out.errors ?? []).some((e) => e.includes("não está cadastrado"))) {
    // o time pode publicar no ambiente dele antes do cadastro; os apps só veem depois
    console.warn(`[${TEAM}] time ainda NÃO cadastrado no hub: publicado no ambiente do time, mas os apps só veem depois de \`hub:register ${TEAM}\``);
    return;
  }
  if (!res.ok || out.ok === false) {
    const msg = `hub recusou (${route}): ${(out.errors ?? [`HTTP ${res.status}`]).join(" | ")}`;
    if (strict) throw new Error(msg);
    console.warn(`[${TEAM}] ${msg}`);
    return;
  }
  console.log(`[${TEAM}] hub ${route === "/validate" ? "validou o catálogo global" : "avisado"} ✓`);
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
      console.error(`[${TEAM}] publicação falhou:`, e);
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
    [path.join(TEAMS_DIR, TEAM, "components"), path.join(repo, "platform/commerce/dist"), path.join(repo, "platform/ui/dist")].forEach(walk);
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
  console.log(`[${TEAM}] observando teams/${TEAM} e os pacotes compilados — salve para publicar`);
}
