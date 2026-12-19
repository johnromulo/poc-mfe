// pnpm dev:all — o ecossistema em modo DESENVOLVIMENTO, com o mesmo painel do start:all:
//   - micro front-ends em `next dev` (recarregam ao salvar)
//   - bibliotecas e componentes em `tsc --watch`
//   - cada time republicando sozinho quando um componente dele muda (team-publish --watch), e o hub
//     em modo dev: aceita a MESMA versão republicada com outro conteúdo (avisa em vez de recusar;
//     em produção, versão publicada é imutável)
import path from "node:path";
import { LIB_BUILD_FILTERS, REGISTRY_DIR, color as c, ensureEnvFiles } from "./ecosystem.js";
import {
  backendServices,
  busyPorts,
  frontendServices,
  printPanel,
  run,
  startAndWait,
  startEcho,
  stopOnSignal,
  watchRegistry,
  type Service,
} from "./services.js";

console.log(c.b("\nVitrine Viva · subindo em modo dev\n"));
const created = ensureEnvFiles();
if (created.length) console.log(c.dim(`.env criados a partir do .env.example: ${created.join(", ")}`));

const backend = backendServices("dev");
const frontends = frontendServices("dev");
const busy = await busyPorts([...backend, ...frontends]);
if (busy.length) {
  console.error(c.no(`portas ocupadas: ${busy.join(", ")}. Pare o que está nelas (outro start:all/dev:all?) e rode de novo.`));
  process.exit(1);
}

// base compilada uma vez (e cada time publicado); depois os watchers mantêm tudo em dia
run("pnpm", ["turbo", "build", ...LIB_BUILD_FILTERS], "compilando bibliotecas e componentes, e publicando cada time");

const watchers: Service[] = [
  {
    id: "tsc-watch",
    label: "tsc --watch (bibliotecas e componentes)",
    cmd: ["pnpm", "turbo", "run", "dev", "--filter=./sdk/*", "--filter=./platform/ui", "--filter=./platform/commerce", "--filter=./teams/*/components/*", "--concurrency=40"],
    cwd: path.resolve(REGISTRY_DIR, "../.."),
    echo: /error TS/,
  },
  {
    id: "publish-watch",
    label: "republicação dos times (team-publish --watch)",
    cmd: [process.execPath, "--env-file-if-exists=.env", "dist/team-publish.js", "--all", "--watch"],
    cwd: REGISTRY_DIR,
    echo: /publicado agora|RECUSAD|falhou|erro/i,
  },
];

stopOnSignal();
await startAndWait(backend);
await startAndWait(watchers);
console.log(c.dim("› micro front-ends em next dev (a primeira página de cada um compila na hora)"));
await startAndWait(frontends);
startEcho();

await printPanel("dev", [
  c.dim("Salvou um componente? O time dele republica sozinho e a página recarrega. SDK e apps: next dev recarrega."),
]);
watchRegistry();
