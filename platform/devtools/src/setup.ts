// pnpm bootstrap — prepara o ambiente depois de clonar (o `pnpm install` roda antes, no script da raiz).
//   1. confere Node e pnpm
//   2. cria cada .env a partir do .env.example (valores de dev: chaves e tokens da POC)
//   3. compila bibliotecas, componentes, registry, API e devtools, e publica cada time no ambiente dele
// Os micro front-ends são compilados no `pnpm start:all`: a Home pré-renderiza buscando o manifesto
// do hub, então o build dela precisa do hub no ar.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LIB_BUILD_FILTERS, apps, color as c, ensureEnvFiles, repo, teams } from "./ecosystem.js";

const step = (n: number, s: string) => console.log(`\n${c.b(`${n}/3`)} ${s}`);
const fail = (msg: string): never => {
  console.error(c.no(`\n✗ ${msg}`));
  process.exit(1);
};

console.log(c.b("\nVitrine Viva · preparando o ambiente"));

step(1, "Node e pnpm");
const pkg = JSON.parse(readFileSync(path.join(repo, "package.json"), "utf8")) as { packageManager: string; engines: { node: string } };
const nodeMajor = Number(process.versions.node.split(".")[0]);
const needNode = Number(/\d+/.exec(pkg.engines.node)?.[0] ?? 0);
if (nodeMajor < needNode) fail(`Node ${process.versions.node} encontrado; o projeto precisa de Node ${pkg.engines.node} (ex.: nvm install ${needNode}).`);
const pnpmV = spawnSync("pnpm", ["--version"], { encoding: "utf8" }).stdout.trim();
console.log(`  node ${process.versions.node} ${c.ok("✓")}   pnpm ${pnpmV} ${c.ok("✓")} ${c.dim(`(o projeto fixa ${pkg.packageManager})`)}`);
console.log(`  dependências do npm instaladas ${c.ok("✓")} ${c.dim("(pnpm install)")}`);

step(2, "arquivos .env (copiados dos .env.example: valores de desenvolvimento)");
const created = ensureEnvFiles();
console.log(created.length ? created.map((f) => `  ${c.ok("+")} ${f}`).join("\n") : `  ${c.dim("todos os .env já existiam (mantidos como estão)")}`);

step(3, "compilando bibliotecas, componentes, registry e API, e publicando cada time no ambiente dele");
const t0 = Date.now();
const r = spawnSync("pnpm", ["turbo", "build", ...LIB_BUILD_FILTERS], { cwd: repo, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
if (r.status !== 0) {
  console.error([r.stdout, r.stderr].join("\n").split("\n").slice(-40).join("\n"));
  fail("o build falhou (saída acima)");
}
const summary = /Tasks:\s+(.*)/.exec(r.stdout)?.[1] ?? "ok";
console.log(`  ${c.ok("✓")} ${summary} ${c.dim(`(${Math.round((Date.now() - t0) / 1000)} s)`)}`);

console.log(`
${c.b("Pronto.")} ${teams().length} times, ${apps().length} micro front-ends.

  ${c.cyan("pnpm start:all")}            produção: sobe tudo (compila os micro front-ends na primeira vez), com portas e cadastro do hub
  ${c.cyan("pnpm dev:all")}              desenvolvimento: o mesmo, com next dev e republicação dos componentes ao salvar
  ${c.cyan("pnpm build:all")}            recompila tudo para produção (depois de mudar o SDK ou um app)
  ${c.cyan("pnpm hub:add pedidos")}      cadastra um time no hub (em outro terminal)
  ${c.cyan("pnpm hub:remove pedidos")}   tira do cadastro
  ${c.cyan("pnpm hub:list")}             mostra o cadastro
`);
