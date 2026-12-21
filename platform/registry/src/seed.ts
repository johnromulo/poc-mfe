// Histórico de versões publicadas, versionado no git (platform/registry/seed/).
// O armazenamento real (storage/) é estado do servidor e fica fora do git; sem este retrato, um
// clone só teria a versão atual de cada componente (é o que o código-fonte tem).
//   seed/teams/<time>/index.json + os arquivos de cada versão ANTERIOR à atual
//   seed/hub-index.json → o que o hub já aceitou dessas versões (sem isso um hub novo reavaliaria
//                         versões antigas pelas regras de hoje e recusaria o time)
// A versão atual de cada componente NÃO vai no retrato: ela é sempre compilada do código, na
// máquina que publica (o build pode sair com outro hash em outro sistema, e a versão é imutável).
// Restauração = mescla: entram as versões que faltam; o que já existe não é tocado.
// Atualizar depois de publicar: pnpm versions:snapshot.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { VersionEntry } from "@poc/remote-runtime/manifest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
export const SEED_DIR = path.join(root, "seed");
// REGISTRY_STORAGE_DIR: outro diretório (ex.: um ambiente de teste não mexe no estado deste)
/** REGISTRY_SKIP_SEED=1: não restaura o histórico (ambiente de teste com os times em outras portas). */
const SKIP = process.env.REGISTRY_SKIP_SEED === "1";
export const STORAGE_DIR = process.env.REGISTRY_STORAGE_DIR ?? path.join(root, "storage");

type TeamIndex = { components: Record<string, Record<string, VersionEntry>>; previews?: Record<string, unknown> };
type HubIndex = { owners: Record<string, string>; seen: Record<string, Record<string, string>> };

const readJson = <T>(file: string, fallback: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback);
const writeJson = (file: string, data: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
};

/** Arquivos de uma versão no armazenamento do time (caminhos relativos), a partir das URLs dela. */
function filesOf(e: VersionEntry): string[] {
  const out: string[] = [];
  for (const a of [e.server, e.client, e.css, e.skeleton, e.native]) if (a) out.push(path.join("public", new URL(a.url).pathname));
  if (e.rsc) out.push(path.join("rsc", `${new URL(e.rsc.url).pathname.replace(/^\/rsc\//, "")}.mjs`));
  for (const p of Object.values(e.provides ?? {})) out.push(path.join("rsc", `${new URL(p.url).pathname.replace(/^\//, "")}.mjs`));
  return out;
}

/** Versão atual (package.json) de cada componente do time: essa não vai para o retrato. */
function currentVersions(team: string): Record<string, string> {
  const dir = path.join(repo, "teams", team, "components");
  if (!existsSync(dir)) return {};
  const out: Record<string, string> = {};
  for (const c of readdirSync(dir)) {
    const pkg = readJson<{ name?: string; version?: string } | null>(path.join(dir, c, "package.json"), null);
    if (pkg?.name && pkg.version) out[pkg.name.slice(`@${team}/`.length)] = pkg.version;
  }
  return out;
}

/** Mescla no ambiente do time as versões do retrato que ainda não estão lá. Devolve quantas entraram. */
export function restoreTeamSeed(team: string): number {
  if (SKIP) return 0;
  const seedDir = path.join(SEED_DIR, "teams", team);
  const seed = readJson<TeamIndex | null>(path.join(seedDir, "index.json"), null);
  if (!seed) return 0;
  const target = path.join(STORAGE_DIR, "teams", team);
  const indexFile = path.join(target, "index.json");
  const index = readJson<TeamIndex>(indexFile, { components: {}, previews: {} });
  const added: string[] = [];
  for (const [name, versions] of Object.entries(seed.components)) {
    for (const [v, e] of Object.entries(versions)) {
      const local = index.components[name]?.[v];
      if (local) {
        // versão que já existia neste computador (publicada antes do mobile): completa só o
        // bundle nativo retroativo do histórico. Um nativo de nascença nunca é trocado.
        const fromSeed = e.native && e.nativeBackfill && (!local.native || local.nativeBackfill) && local.native?.url !== e.native.url;
        if (!fromSeed) continue;
        const f = path.join("public", new URL(e.native!.url).pathname);
        if (!existsSync(path.join(seedDir, f))) continue;
        mkdirSync(path.dirname(path.join(target, f)), { recursive: true });
        cpSync(path.join(seedDir, f), path.join(target, f));
        local.native = e.native;
        local.nativeBackfill = true;
        added.push(`${name}@${v} (nativo)`);
        continue;
      }
      for (const f of filesOf(e)) {
        const from = path.join(seedDir, f);
        const to = path.join(target, f);
        if (existsSync(from) && !existsSync(to)) {
          mkdirSync(path.dirname(to), { recursive: true });
          cpSync(from, to);
        }
      }
      (index.components[name] ??= {})[v] = e;
      added.push(`${name}@${v}`);
    }
  }
  if (!added.length) return 0;
  const clientManifest = path.join("rsc", "client-manifest.json");
  if (existsSync(path.join(seedDir, clientManifest)) && !existsSync(path.join(target, clientManifest))) {
    mkdirSync(path.join(target, "rsc"), { recursive: true });
    cpSync(path.join(seedDir, clientManifest), path.join(target, clientManifest));
  }
  index.previews = { ...(seed.previews ?? {}), ...(index.previews ?? {}) };
  writeJson(indexFile, index);
  console.log(`[${team}] ${added.length} versões anteriores restauradas do histórico (platform/registry/seed)`);
  return added.length;
}

/** Mescla no índice do hub o que o retrato diz que já foi aceito. */
export function restoreHubSeed(hubDir: string): number {
  if (SKIP) return 0;
  const seed = readJson<HubIndex | null>(path.join(SEED_DIR, "hub-index.json"), null);
  if (!seed) return 0;
  const file = path.join(hubDir, "index.json");
  const index = readJson<HubIndex>(file, { owners: {}, seen: {} });
  let added = 0;
  for (const [name, versions] of Object.entries(seed.seen)) {
    for (const [v, fp] of Object.entries(versions)) {
      if (index.seen[name]?.[v]) continue;
      (index.seen[name] ??= {})[v] = fp;
      added++;
    }
  }
  for (const [name, owner] of Object.entries(seed.owners)) index.owners[name] ??= owner;
  if (!added) return 0;
  writeJson(file, index);
  console.log(`[hub] ${added} versões anteriores já aceitas, restauradas do histórico (platform/registry/seed)`);
  return added;
}

/** storage/ → seed/: as versões anteriores à atual de cada componente, com os arquivos delas. */
export function snapshot(teams: string[]) {
  rmSync(SEED_DIR, { recursive: true, force: true });
  const kept: Record<string, Set<string>> = {};
  for (const team of teams) {
    const from = path.join(STORAGE_DIR, "teams", team);
    const index = readJson<TeamIndex | null>(path.join(from, "index.json"), null);
    if (!index) continue;
    const current = currentVersions(team);
    const seed: TeamIndex = { components: {}, previews: index.previews ?? {} };
    for (const [name, versions] of Object.entries(index.components)) {
      for (const [v, e] of Object.entries(versions)) {
        if (current[name] === v) continue;
        (seed.components[name] ??= {})[v] = e;
        (kept[name] ??= new Set()).add(v);
        for (const f of filesOf(e)) {
          if (existsSync(path.join(from, f))) {
            mkdirSync(path.dirname(path.join(SEED_DIR, "teams", team, f)), { recursive: true });
            cpSync(path.join(from, f), path.join(SEED_DIR, "teams", team, f));
          }
        }
      }
    }
    const clientManifest = path.join("rsc", "client-manifest.json");
    if (existsSync(path.join(from, clientManifest))) cpSync(path.join(from, clientManifest), path.join(SEED_DIR, "teams", team, clientManifest));
    writeJson(path.join(SEED_DIR, "teams", team, "index.json"), seed);
  }
  const hub = readJson<HubIndex | null>(path.join(STORAGE_DIR, "hub", "index.json"), null);
  if (hub) {
    const seen: HubIndex["seen"] = {};
    for (const [name, versions] of Object.entries(hub.seen)) {
      for (const [v, fp] of Object.entries(versions)) if (kept[name]?.has(v)) (seen[name] ??= {})[v] = fp;
    }
    writeJson(path.join(SEED_DIR, "hub-index.json"), { owners: hub.owners, seen });
  }
}
