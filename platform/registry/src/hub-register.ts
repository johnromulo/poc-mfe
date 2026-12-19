// Cadastro de um time no hub — feito UMA vez (e de novo só se mudar URL, chave ou o que é dele).
//   node dist/hub-register.js --team produto
// Lê o que o time declara (teams/<time>/team.json) e a chave PÚBLICA e a URL do ambiente dele
// (teams/<time>/.env). Na empresa: o time abre um pedido de cadastro, a plataforma aprova.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
const TEAM = (() => {
  const i = process.argv.indexOf("--team");
  const t = i === -1 ? undefined : process.argv[i + 1];
  if (!t || !/^[a-z0-9-]+$/.test(t)) throw new Error("use --team <time>");
  return t;
})();
const teamDir = path.join(repo, "teams", TEAM);
const teamJson = JSON.parse(readFileSync(path.join(teamDir, "team.json"), "utf8")) as {
  name: string;
  description?: string;
  contracts?: string[];
  events?: string[];
};
const env = path.join(teamDir, ".env");
if (existsSync(env)) process.loadEnvFile(env);
const url = process.env.TEAM_REGISTRY_URL?.replace(/\/$/, "");
const publicKey = process.env.TEAM_PUBLIC_KEY?.trim();
if (!url || !publicKey) throw new Error(`teams/${TEAM}/.env precisa de TEAM_REGISTRY_URL e TEAM_PUBLIC_KEY`);

const file = path.join(root, "hub", "teams.json");
const all = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>) : {};
const before = all[TEAM] as { registeredAt?: number } | undefined;
all[TEAM] = {
  name: TEAM,
  description: teamJson.description,
  manifestUrl: `${url}/manifest.json`,
  origin: url,
  publicKey,
  contracts: teamJson.contracts ?? [],
  events: teamJson.events ?? [],
  registeredAt: before?.registeredAt ?? Date.now(),
};
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 2) + "\n");
console.log(`[hub] time ${TEAM} ${before ? "atualizado" : "cadastrado"}: ${url} · contratos ${JSON.stringify(teamJson.contracts ?? [])} · eventos ${JSON.stringify(teamJson.events ?? [])}`);
console.log("[hub] o hub carrega o cadastro sozinho em até 2 s (não precisa reiniciar)");
