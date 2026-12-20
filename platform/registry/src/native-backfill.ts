// Backfill nativo: dá bundle do app mobile às versões publicadas ANTES do app existir.
//   node dist/native-backfill.js --team produto     (ou --all)
// Essas versões nunca tiveram view nativa. O bundle é gerado da view nativa ATUAL com a versão alvo
// em __MFE_VERSION__: a view reproduz o layout que AQUELA versão tem na web (só POC). Ele é só
// ACRESCENTADO à versão, marcado como `nativeBackfill`: o que a web recebe dela não muda, e o hub
// recusa qualquer outra alteração (rodar de novo regera os retroativos, nunca os de versões novas).
// Depois assina o manifesto do time de novo (team-publish --resign), e o hub puxa.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { VersionEntry } from "@poc/remote-runtime/manifest";
import { bundleNative } from "./native-build.js";
import { STORAGE_DIR } from "./seed.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
const TEAMS_DIR = path.join(repo, "teams");

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
};
const teams = process.argv.includes("--all")
  ? readdirSync(TEAMS_DIR).filter((t) => existsSync(path.join(TEAMS_DIR, t, "team.json")))
  : [arg("--team") ?? ""].filter(Boolean);
if (!teams.length) throw new Error("use --team <time> (ou --all)");

const sri = (buf: Buffer) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const shortHash = (buf: Buffer) => createHash("sha256").update(buf).digest("hex").slice(0, 12);

for (const team of teams) {
  // cada time com o ambiente dele (processo próprio: o .env de um time não vaza para o outro)
  if (teams.length > 1) {
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--team", team], { stdio: "inherit" });
    continue;
  }
  const envFile = path.join(TEAMS_DIR, team, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const PUBLIC_URL = process.env.TEAM_REGISTRY_URL ?? "";
  if (!PUBLIC_URL) throw new Error(`teams/${team}/.env sem TEAM_REGISTRY_URL`);
  const HUB_URL = (process.env.HUB_URL ?? "http://localhost:4001").replace(/\/$/, "");
  const API_URL = (process.env.MOCK_API_URL ?? "http://localhost:4500").replace(/\/$/, "");
  const define = {
    "process.env.NODE_ENV": '"production"',
    __MFE_MEDIA_URL__: JSON.stringify(`${HUB_URL}/media`),
    __MFE_API_URL__: JSON.stringify(API_URL),
  };
  const storage = path.join(STORAGE_DIR, "teams", team);
  const indexFile = path.join(storage, "index.json");
  if (!existsSync(indexFile)) throw new Error(`${team}: nada publicado ainda (${indexFile})`);
  const index = JSON.parse(readFileSync(indexFile, "utf8")) as { components: Record<string, Record<string, VersionEntry>> };

  const compDir = path.join(TEAMS_DIR, team, "components");
  let changed = 0;
  for (const dir of existsSync(compDir) ? readdirSync(compDir) : []) {
    const pkgDir = path.join(compDir, dir);
    const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8")) as { name: string; version: string; mfe?: unknown };
    // só componentes que têm versão para o app (um RSC, por exemplo, não tem)
    if (!pkg.mfe || !existsSync(path.join(pkgDir, "src", "index.native.tsx"))) continue;
    const name = pkg.name.slice(team.length + 2);
    const versions = index.components[name] ?? {};
    const missing = Object.values(versions).filter((e) => (!e.native || e.nativeBackfill) && e.version !== pkg.version);
    if (!missing.length) continue;
    const entryFile = path.join(pkgDir, "dist", "index.native.js");
    if (!existsSync(entryFile)) throw new Error(`${name}: compile o pacote antes (falta dist/index.native.js)`);
    const outDir = path.join(storage, "public", "c", name);
    mkdirSync(outDir, { recursive: true });
    const done: string[] = [];
    for (const e of missing) {
      const { code } = await bundleNative(name, entryFile, {
        define: { ...define, __MFE_VERSION__: JSON.stringify(e.version) },
        absWorkingDir: repo,
        sourcesOf: (m) => Object.keys(m.inputs),
      });
      const integrity = sri(code);
      if (e.native?.integrity === integrity) continue;
      const file = `${e.version}-${shortHash(code)}.native.js`;
      writeFileSync(path.join(outDir, file), code);
      e.native = { url: `${PUBLIC_URL}/c/${name}/${file}`, integrity, size: code.length };
      e.nativeBackfill = true;
      done.push(e.version);
      changed++;
    }
    if (done.length) console.log(`[${team}] ${name}: bundle nativo retroativo, com o layout de cada versão, em ${done.join(", ")}`);

  }
  // retroativas já no índice mas ainda fora do manifesto assinado (ex.: o hub recusou na rodada anterior)
  const signedFile = path.join(storage, "public", "manifest.json");
  const signed = existsSync(signedFile)
    ? (JSON.parse((JSON.parse(readFileSync(signedFile, "utf8")) as { payload: string }).payload) as { components: Record<string, { versions: Record<string, VersionEntry> }> })
    : { components: {} };
  const unsigned = Object.entries(index.components).some(([n, vs]) =>
    Object.values(vs).some((e) => e.nativeBackfill && !signed.components[n]?.versions[e.version]?.nativeBackfill),
  );
  if (!changed && !unsigned) {
    console.log(`[${team}] nada para completar: todas as versões já têm bundle nativo (ou não há código nativo)`);
    continue;
  }
  if (changed) writeFileSync(indexFile, JSON.stringify(index, null, 2) + "\n");
  // assina o manifesto do time de novo e avisa o hub (ele confere que só o bundle nativo foi acrescentado)
  execFileSync(process.execPath, [path.join(root, "dist", "team-publish.js"), "--team", team, "--resign"], { stdio: "inherit" });
}
