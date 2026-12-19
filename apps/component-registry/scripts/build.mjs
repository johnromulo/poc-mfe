// Compila cada componente em DOIS artefatos imutáveis e endereçados por conteúdo:
//   *.server.cjs -> avaliado no Node do host (SSR) dentro de um vm com require allowlist
//   *.client.mjs -> carregado no browser, verificado por SRI e hidratado
// React NÃO vai no bundle: vem do "shared scope" do host (ideia emprestada do Module Federation).
import * as esbuild from "esbuild";
import { createHash, createPrivateKey, sign } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
// Cada microcomponente é um pacote do monorepo em remotes/<nome>, com versão e
// modo de consumo no próprio package.json (campo "mfe"). O registry só descobre e publica.
const REMOTES_DIR = path.join(repo, "remotes");
const WATCH_DIRS = [REMOTES_DIR, path.join(repo, "packages/commerce/src")];
const dist = path.join(root, "dist");
const PUBLIC_URL = process.env.REGISTRY_PUBLIC_URL ?? "http://localhost:4001";
const RSC_URL = process.env.REGISTRY_RSC_URL ?? "http://localhost:4002";
const distRsc = path.join(root, "dist-rsc"); // NÃO é público: só o servidor RSC do registry lê
const SHARED = { react: "^19.0.0", "react/jsx-runtime": "^19.0.0" };
const MANIFEST_TTL_MS = 7 * 24 * 3600 * 1000;
// Fotos do catálogo: servidas pelo próprio registry (CDN), não pelos apps.
const MEDIA_URL = `${PUBLIC_URL}/media`;
// constante injetada em todos os bundles (server, client e rsc) — ver packages/commerce/src/media.ts
const DEFINE = { "process.env.NODE_ENV": '"production"', __MFE_MEDIA_URL__: JSON.stringify(MEDIA_URL) };

const sri = (buf) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const shortHash = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 12);

// No cliente, "import React from 'react'" vira leitura de globalThis.__MFE_SHARED__.
const sharedScopePlugin = {
  name: "shared-scope",
  setup(b) {
    b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (a) => ({ path: a.path, namespace: "shared" }));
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
// host sabe qual bundle publicado (assinado + SRI) carregar para cada referência.
function useClientPlugin(clientIdsByPath, refs) {
  return {
    name: "use-client-references",
    setup(b) {
      b.onLoad({ filter: /\.[jt]sx?$/ }, async (a) => {
        const src = readFileSync(a.path, "utf8");
        if (!/^\s*["']use client["']/.test(src)) return undefined;
        const id = clientIdsByPath.get(a.path);
        if (!id) throw new Error(`${path.relative(repo, a.path)} é "use client" mas não é a entrada de nenhum pacote em remotes/`);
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

async function bundleRsc(entry, clientIdsByPath) {
  const refs = new Set();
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
  });
  return { code: Buffer.from(r.outputFiles[0].contents), clientRefs: [...refs] };
}

async function bundle(entry, target) {
  const common = {
    entryPoints: [entry],
    bundle: true,
    write: false,
    jsx: "automatic",
    minify: true,
    legalComments: "none",
    define: DEFINE,
  };
  const r =
    target === "server"
      ? await esbuild.build({ ...common, format: "cjs", platform: "neutral", external: Object.keys(SHARED) })
      : await esbuild.build({ ...common, format: "esm", platform: "browser", plugins: [sharedScopePlugin] });
  return Buffer.from(r.outputFiles[0].contents);
}

function discoverRemotes() {
  const config = {};
  for (const dir of readdirSync(REMOTES_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const pkgDir = path.join(REMOTES_DIR, dir.name);
    const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    if (!pkg.mfe) continue;
    const name = pkg.name.replace(/^@remotes\//, "");
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`nome inválido em ${pkg.name}`);
    // realpath: é o caminho que o esbuild enxerga ao resolver o symlink do workspace
    config[name] = {
      ...pkg.mfe,
      version: pkg.version,
      entry: realpathSync(path.join(pkgDir, pkg.main ?? "src/index.tsx")),
      // CSS do componente (campo "style" do package.json): vira artefato próprio, com SRI
      style: pkg.style ? realpathSync(path.join(pkgDir, pkg.style)) : null,
    };
  }
  return config;
}

async function buildAll() {
  const config = discoverRemotes();
  const components = {};
  const clientIdsByPath = new Map(Object.entries(config).map(([n, d]) => [d.entry, n]));
  const rscClientManifest = {};

  for (const [name, def] of Object.entries(config)) {
    const outDir = path.join(dist, "c", name);
    mkdirSync(outDir, { recursive: true });
    const entry = { version: def.version, kind: def.kind ?? "island", hydrate: def.hydrate ?? false };

    // Estilo também é runtime: só classes .vv-<nome>__* + tokens --vv-* definidos pelo host.
    if (def.style) {
      const r = await esbuild.build({ entryPoints: [def.style], bundle: true, write: false, minify: true, loader: { ".css": "css" } });
      const css = Buffer.from(r.outputFiles[0].contents);
      const file = `${def.version}-${shortHash(css)}.css`;
      writeFileSync(path.join(outDir, file), css);
      entry.css = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity: sri(css), size: css.length };
    }

    if (entry.kind === "rsc") {
      const { code, clientRefs } = await bundleRsc(def.entry, clientIdsByPath);
      const file = `${def.version}-${shortHash(code)}`;
      mkdirSync(path.join(distRsc, name), { recursive: true });
      writeFileSync(path.join(distRsc, name, file + ".mjs"), code);
      // A URL fixa a versão exata do código RSC → o manifesto assinado decide o que roda.
      entry.rsc = { url: `${RSC_URL}/rsc/${name}/${file}`, size: code.length };
      entry.clientRefs = clientRefs;
      components[name] = entry;
      continue;
    }

    const server = await bundle(def.entry, "server");
    const sFile = `${def.version}-${shortHash(server)}.server.cjs`;
    writeFileSync(path.join(outDir, sFile), server);
    entry.server = { url: `${PUBLIC_URL}/c/${name}/${sFile}`, integrity: sri(server), size: server.length };

    if (def.hydrate || def.kind === "client") {
      const client = await bundle(def.entry, "client");
      const cFile = `${def.version}-${shortHash(client)}.client.mjs`;
      writeFileSync(path.join(outDir, cFile), client);
      entry.client = { url: `${PUBLIC_URL}/c/${name}/${cFile}`, integrity: sri(client), size: client.length };
      // manifesto de cliente do React (formato do react-server-dom-webpack)
      rscClientManifest[name] = { id: name, chunks: [], name: "default" };
      rscClientManifest[`${name}#default`] = { id: name, chunks: [], name: "default" };
    }
    components[name] = entry;
  }

  // referências de cliente usadas por um RSC precisam ter bundle de cliente publicado
  for (const [name, c] of Object.entries(components)) {
    for (const ref of c.clientRefs ?? []) {
      if (!components[ref]?.client) throw new Error(`${name} usa "${ref}", que não tem bundle de cliente`);
    }
  }
  mkdirSync(distRsc, { recursive: true });
  writeFileSync(path.join(distRsc, "client-manifest.json"), JSON.stringify(rscClientManifest));

  // o que mudou desde o último manifesto (para invalidar só o necessário nos hosts)
  let previous = {};
  try {
    previous = JSON.parse(JSON.parse(readFileSync(path.join(dist, "manifest.json"), "utf8")).payload).components;
  } catch {}
  const fingerprint = (c) =>
    JSON.stringify([c?.version, c?.server?.integrity, c?.client?.integrity, c?.rsc?.url, c?.css?.integrity]);
  const changed = Object.keys({ ...previous, ...components }).filter(
    (n) => fingerprint(previous[n]) !== fingerprint(components[n]),
  );

  const now = Date.now();
  const payload = JSON.stringify({
    registry: PUBLIC_URL,
    issuedAt: now,
    expiresAt: now + MANIFEST_TTL_MS,
    shared: SHARED,
    components,
  });
  const key = createPrivateKey(readFileSync(path.join(root, "keys/registry.key")));
  const signature = sign(null, Buffer.from(payload), key).toString("base64");
  writeFileSync(path.join(dist, "manifest.json"), JSON.stringify({ payload, signature }));

  const summary = Object.entries(components)
    .map(([n, c]) =>
      c.rsc
        ? `${n}@${c.version} (rsc ${c.rsc.size}B → refs: ${c.clientRefs.join(",") || "nenhuma"}${c.css ? `, css ${c.css.size}B` : ""})`
        : `${n}@${c.version} (srv ${c.server.size}B${c.client ? `, cli ${c.client.size}B` : ", sem JS"}${c.css ? `, css ${c.css.size}B` : ""})`,
    )
    .join(" | ");
  console.log(`[registry] manifesto assinado ${new Date(now).toLocaleTimeString()} → ${summary}`);
  if (changed.length) await notifyHosts(key, now, changed);
}

// Webhook de publicação: avisa os micro front-ends para invalidar o cache (`use cache`)
// dos componentes que mudaram. Corpo assinado com a mesma chave do manifesto.
const WEBHOOKS = (process.env.REGISTRY_WEBHOOKS ?? "http://localhost:3000/api/remote-revalidate").split(",").filter(Boolean);
async function notifyHosts(key, issuedAt, changed) {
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
        console.log(`[registry] webhook ${url} indisponível (${e.cause?.code ?? e.message})`);
      }
    }),
  );
}

await buildAll();

if (process.argv.includes("--watch")) {
  // Builds serializados (nunca 2 em paralelo).
  let timer;
  let running = false;
  let pending = false;
  const run = async () => {
    if (running) return void (pending = true);
    running = true;
    try {
      await buildAll();
    } catch (e) {
      console.error("[registry] build falhou:", e);
    } finally {
      running = false;
      if (pending) {
        pending = false;
        run();
      }
    }
  };
  // Polling de mtime: funciona em qualquer ambiente (fs.watch/FSEvents pode não emitir
  // eventos em sandbox, container ou volume de rede).
  const signature = () => {
    const files = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.name === "node_modules") continue;
        const p = path.join(d, e.name);
        e.isDirectory() ? walk(p) : files.push(p);
      }
    };
    WATCH_DIRS.forEach(walk);
    return files.map((f) => `${f}:${statSync(f).mtimeMs}`).join("|");
  };
  let last = signature();
  setInterval(() => {
    const now = signature();
    if (now !== last) {
      last = now;
      clearTimeout(timer);
      timer = setTimeout(run, 150);
    }
  }, 400);
  console.log("[registry] observando remotes/ e packages/commerce — salve para publicar uma nova versão");
}
