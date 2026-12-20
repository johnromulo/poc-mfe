// O que existe no monorepo: times, ambientes dos times, micro front-ends e o cadastro do hub.
// Tudo descoberto pelas pastas (time novo / app novo aparece sem mexer aqui).
import { spawnSync, type SpawnOptions, type SpawnSyncOptions } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Windows: o pnpm (e outros binários do npm) é um .cmd, que só roda pelo shell; e não há grupo
// de processos para matar com kill(-pid). Estas opções valem para macOS, Linux e Windows.
export const IS_WIN = process.platform === "win32";

/** Opções de spawn para um comando: shell só no Windows e só para o que não é o próprio node. */
export function spawnOpts<T extends SpawnOptions | SpawnSyncOptions>(cmd: string, o: T): T {
  return { ...o, shell: IS_WIN && cmd !== process.execPath, windowsHide: true };
}

export function runSync(cmd: string, args: string[], o: SpawnSyncOptions = {}) {
  return spawnSync(cmd, args, spawnOpts(cmd, { encoding: "utf8", ...o }));
}

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const REGISTRY_DIR = path.join(repo, "platform/registry");
export const HUB_URL = "http://localhost:4001";
export const API_URL = "http://localhost:4500";
/** Tudo menos os micro front-ends (que precisam do hub no ar para compilar). */
export const LIB_BUILD_FILTERS = ["--filter=./sdk/*", "--filter=./platform/*", "--filter=./teams/*/components/*"];
const TEAMS_DIR = path.join(repo, "teams");

export type Team = { name: string; description: string; envUrl: string | null };
export type App = { name: string; team: string; dir: string; port: number; basePath: string; publicUrl: string };

function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => /^[A-Z0-9_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
  );
}

export function teams(): Team[] {
  return readdirSync(TEAMS_DIR)
    .filter((t) => existsSync(path.join(TEAMS_DIR, t, "team.json")))
    .sort()
    .map((t) => {
      const j = JSON.parse(readFileSync(path.join(TEAMS_DIR, t, "team.json"), "utf8")) as { description?: string };
      return { name: t, description: j.description ?? "", envUrl: readEnv(path.join(TEAMS_DIR, t, ".env")).TEAM_REGISTRY_URL ?? null };
    });
}

export function apps(): App[] {
  const out: App[] = [];
  for (const t of teams()) {
    const dir = path.join(TEAMS_DIR, t.name, "apps");
    if (!existsSync(dir)) continue;
    for (const a of readdirSync(dir)) {
      const appDir = path.join(dir, a);
      const pkgFile = path.join(appDir, "package.json");
      if (!existsSync(pkgFile)) continue;
      // app mobile (Expo) não é micro front-end web: sobe com `pnpm mobile`, fora do start:all
      if (!existsSync(path.join(appDir, "next.config.ts"))) continue;
      const pkg = JSON.parse(readFileSync(pkgFile, "utf8")) as { name: string; scripts?: { start?: string } };
      const port = Number(/-p\s+(\d+)/.exec(pkg.scripts?.start ?? "")?.[1] ?? 0);
      const conf = existsSync(path.join(appDir, "next.config.ts")) ? readFileSync(path.join(appDir, "next.config.ts"), "utf8") : "";
      const basePath = /basePath:\s*"([^"]*)"/.exec(conf)?.[1] ?? "";
      out.push({ name: pkg.name, team: t.name, dir: appDir, port, basePath, publicUrl: `http://localhost:3000${basePath || "/"}` });
    }
  }
  return out.sort((a, b) => a.port - b.port);
}

/** Primeira vez depois de clonar: cria cada .env a partir do .env.example (valores de dev). */
export function ensureEnvFiles(): string[] {
  const created: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 4) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".") && e.name !== ".env.example") continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.name === ".env.example" && !existsSync(path.join(d, ".env"))) {
        copyFileSync(p, path.join(d, ".env"));
        created.push(path.relative(repo, path.join(d, ".env")));
      }
    }
  };
  for (const top of ["platform", "teams"]) walk(path.join(repo, top), 0);
  return created;
}

type HubTeam = { name: string; origin?: string; components?: string[]; lastError?: string | null };

/** Cadastro do hub: pelo hub no ar (com os componentes aceitos) ou, se ele estiver fora, pelo arquivo. */
export async function hubRegistry(): Promise<{ live: boolean; registered: Record<string, HubTeam> }> {
  try {
    const res = await fetch(`${HUB_URL}/teams`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) return { live: true, registered: (await res.json()) as Record<string, HubTeam> };
  } catch {
    // hub fora do ar: cai no arquivo
  }
  const file = path.join(REGISTRY_DIR, "hub/teams.json");
  const registered = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, HubTeam>) : {};
  return { live: false, registered };
}

const c = {
  b: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  ok: (s: string) => `\x1b[32m${s}\x1b[0m`,
  no: (s: string) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
};
export const color = c;

/** Bloco "Cadastro do hub": quem está cadastrado (com os componentes aceitos) e quem está fora. */
export async function registryBlock(): Promise<string> {
  const { live, registered } = await hubRegistry();
  const lines = [c.b(`Cadastro do hub${live ? "" : c.dim(" (hub fora do ar: lendo platform/registry/hub/teams.json)")}`)];
  for (const t of teams()) {
    const r = registered[t.name];
    if (r) {
      const comps = r.components?.length ? r.components.join(", ") : c.dim("(ainda sem componentes aceitos)");
      const err = r.lastError ? c.no(`  ⚠ ${r.lastError}`) : "";
      lines.push(`  ${c.ok("✓")} ${t.name.padEnd(10)} ${c.dim(t.envUrl ?? "")}  ${comps}${err}`);
    } else {
      lines.push(`  ${c.no("✗")} ${t.name.padEnd(10)} ${c.dim(t.envUrl ?? "")}  fora do cadastro → ${c.cyan(`pnpm hub:add ${t.name}`)}`);
    }
  }
  return lines.join("\n");
}
