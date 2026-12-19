// pnpm versions:snapshot — copia as versões publicadas (storage/) para o histórico versionado
// (seed/), para um clone novo ter todas as versões de cada componente, não só a atual.
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { SEED_DIR, STORAGE_DIR, snapshot } from "./seed.js";

const teamsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../teams");
const teams = readdirSync(teamsDir).filter((t) => existsSync(path.join(teamsDir, t, "team.json")));
snapshot(teams);
for (const t of teams) {
  const idx = path.join(SEED_DIR, "teams", t, "index.json");
  if (!existsSync(idx)) continue;
  const { components } = (await import(`file://${idx.split(path.sep).join("/")}`, { with: { type: "json" } })).default as {
    components: Record<string, Record<string, unknown>>;
  };
  console.log(`  ${t.padEnd(10)} ${Object.entries(components).map(([n, v]) => `${n} (${Object.keys(v).join(", ")})`).join(" · ")}`);
}
console.log(`\nhistórico salvo em ${path.relative(process.cwd(), SEED_DIR) || SEED_DIR} (a partir de ${path.relative(process.cwd(), STORAGE_DIR)}). Commite a pasta.`);
