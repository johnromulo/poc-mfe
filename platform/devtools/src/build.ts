// Compilação completa do ecossistema (pnpm build:all, e o start:all quando falta build).
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { LIB_BUILD_FILTERS, REGISTRY_DIR, apps, color as c, ensureEnvFiles, repo, teams } from "./ecosystem.js";
import { backendServices, busyPorts, frontendServices, run, startAndWait, stopChildren } from "./services.js";

/** O que precisa existir para o start:all subir em produção sem compilar. */
export function missingBuilds(): string[] {
  const need = [
    "platform/registry/dist/hub.js",
    "platform/registry/dist/team-server.js",
    "platform/mock-api/dist/server.js",
    "sdk/remote-next/dist/index.js",
    ...teams().map((t) => `platform/registry/storage/teams/${t.name}/public/manifest.json`),
    ...apps().map((a) => path.relative(repo, path.join(a.dir, ".next/BUILD_ID"))),
  ];
  return need.filter((f) => !existsSync(path.join(repo, f)));
}

/** Data do build de produção mais antigo dos micro front-ends (para o painel). */
export function appsBuiltAt(): Date | null {
  const times = apps()
    .map((a) => path.join(a.dir, ".next/BUILD_ID"))
    .filter(existsSync)
    .map((f) => statSync(f).mtimeMs);
  return times.length ? new Date(Math.min(...times)) : null;
}

/**
 * 1. .env a partir dos .env.example
 * 2. bibliotecas, componentes, registry e API (o build do registry publica cada time no ambiente dele)
 * 3. micro front-ends (`next build`): a Home pré-renderiza buscando o manifesto, então o hub (e os
 *    ambientes dos times) precisam estar no ar. Sobem só durante este passo, se já não estiverem.
 */
export async function buildAll() {
  const created = ensureEnvFiles();
  if (created.length) console.log(c.dim(`.env criados a partir do .env.example: ${created.join(", ")}`));

  const running = await busyPorts(frontendServices("prod"));
  if (running.length) {
    console.error(
      c.no(`os micro front-ends estão no ar (${running.join(", ")}). Pare o start:all/dev:all antes: o build reescreve a pasta .next deles.`),
    );
    process.exit(1);
  }

  run("pnpm", ["turbo", "build", ...LIB_BUILD_FILTERS], "compilando bibliotecas, componentes, registry e API (e publicando cada time no ambiente dele)");

  const backend = backendServices("prod");
  const busy = await busyPorts(backend);
  let started = false;
  if (busy.length === 0) {
    console.log(c.dim("› subindo hub, ambientes dos times e API só para o build dos micro front-ends"));
    await startAndWait(backend);
    started = true;
  } else if (busy.length < backend.length) {
    console.error(c.no(`parte da plataforma já está no ar (${busy.join(", ")}) e parte não. Pare o que está rodando e tente de novo.`));
    process.exit(1);
  } else {
    console.log(c.dim("› hub, ambientes dos times e API já estão no ar: usando esses"));
  }

  try {
    run("pnpm", ["turbo", "build", ...apps().map((a) => `--filter=${a.name}`)], "compilando os micro front-ends (next build)");
  } finally {
    if (started) await stopChildren(backend);
  }
}

export { REGISTRY_DIR };
