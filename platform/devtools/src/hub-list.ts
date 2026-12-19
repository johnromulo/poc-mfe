// pnpm hub:list — mostra quais times estão cadastrados no hub (e os componentes aceitos de cada um).
import { registryBlock } from "./ecosystem.js";

console.log(await registryBlock());
