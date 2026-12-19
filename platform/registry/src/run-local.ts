// Sobe localmente o ambiente de cada time + o hub (scripts start e dev do registry), igual em
// Windows, macOS e Linux (sem `for ... &`, `wait` nem `VAR=valor` de shell Unix).
//   node dist/run-local.js        → produção (NODE_ENV=production nos ambientes dos times)
//   node dist/run-local.js --dev  → desenvolvimento + republicação ao salvar (team-publish --watch)
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const teamsDir = path.resolve(root, "../../teams");
const DEV = process.argv.includes("--dev");
const teams = readdirSync(teamsDir).filter((t) => existsSync(path.join(teamsDir, t, "team.json")));

const children: ChildProcess[] = [];
const run = (args: string[], env: Record<string, string> = {}) => {
  const ch = spawn(process.execPath, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });
  children.push(ch);
  ch.on("exit", (code) => {
    if (!stopping && code) console.error(`[registry] processo saiu com código ${code}: node ${args.join(" ")}`);
  });
};

for (const t of teams) {
  run(["--conditions=react-server", "dist/team-server.js", "--team", t], DEV ? {} : { NODE_ENV: "production" });
}
run(["--env-file-if-exists=.env", "dist/hub.js"], DEV ? { HUB_DEV: "1" } : {});
if (DEV) run(["--env-file-if-exists=.env", "dist/team-publish.js", "--all", "--watch"]);

let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  for (const ch of children) ch.kill();
  setTimeout(() => process.exit(0), 500);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
