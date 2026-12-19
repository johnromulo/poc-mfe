// Tira um time do cadastro do hub:  node dist/hub-unregister.js --team pedidos
// O hub relê o cadastro sozinho (em até 2 s) e tira os componentes do time do manifesto global.
// O ambiente do time continua no ar e com tudo publicado: só deixa de estar ligado ao hub.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEAM = (() => {
  const i = process.argv.indexOf("--team");
  const t = i === -1 ? undefined : process.argv[i + 1];
  if (!t || !/^[a-z0-9-]+$/.test(t)) throw new Error("use --team <time>");
  return t;
})();
const file = path.join(root, "hub", "teams.json");
const all = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>) : {};
if (!all[TEAM]) {
  console.log(`[hub] o time ${TEAM} já não está cadastrado`);
} else {
  delete all[TEAM];
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n");
  console.log(`[hub] time ${TEAM} removido do cadastro: o hub tira os componentes dele do manifesto global em até 2 s`);
}
