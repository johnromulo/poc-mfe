// pnpm start:all — sobe o ecossistema em PRODUÇÃO (next start) com o que já está compilado e fica
// no terminal: painel de portas + cadastro do hub, eventos do hub e da API, e o cadastro
// reimpresso quando muda (pnpm hub:add / hub:remove em outro terminal). Ctrl+C derruba tudo.
//   Sem build ainda (clone novo)? Compila antes, como o pnpm build:all.
//   Mudou o SDK ou o código de um app? Rode pnpm build:all (ou start:all --build).
//   Mudou só um componente? Não precisa: publique a versão e os apps pegam sozinhos.
import { color as c, ensureEnvFiles } from "./ecosystem.js";
import { appsBuiltAt, buildAll, missingBuilds } from "./build.js";
import { backendServices, busyPorts, frontendServices, printPanel, startAndWait, startEcho, stopOnSignal, watchRegistry } from "./services.js";

console.log(c.b("\nVitrine Viva · subindo em produção\n"));
ensureEnvFiles();
const backend = backendServices("prod");
const frontends = frontendServices("prod");
const busy = await busyPorts([...backend, ...frontends]);
if (busy.length) {
  console.error(c.no(`portas ocupadas: ${busy.join(", ")}. Pare o que está nelas (outro start:all/dev:all?) e rode de novo.`));
  process.exit(1);
}

const missing = missingBuilds();
if (process.argv.includes("--build") || missing.length) {
  if (missing.length) console.log(c.dim(`sem build de produção (${missing.length} itens, ex.: ${missing[0]}): compilando antes`));
  await buildAll();
}

stopOnSignal();
await startAndWait(backend);
await startAndWait(frontends);
startEcho();

const built = appsBuiltAt();
await printPanel("prod", [
  c.dim(
    `Build dos micro front-ends: ${built ? built.toLocaleString("pt-BR") : "—"}. Mudou SDK ou app? pnpm build:all. Mudou componente? Só publicar.`,
  ),
]);
watchRegistry();
