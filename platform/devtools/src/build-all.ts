// pnpm build:all — compila tudo para produção: bibliotecas, componentes (publicando cada time no
// ambiente dele), registry, API e os micro front-ends. Depois: pnpm start:all.
import { color as c } from "./ecosystem.js";
import { buildAll } from "./build.js";

console.log(c.b("\nVitrine Viva · compilando tudo para produção\n"));
const t0 = Date.now();
await buildAll();
console.log(`\n${c.b("Pronto")} em ${Math.round((Date.now() - t0) / 1000)} s. Suba com ${c.cyan("pnpm start:all")}.\n`);
process.exit(0);
