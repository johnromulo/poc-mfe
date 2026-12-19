// Instância PRIVADA do deserializador Flight (react-server-dom-webpack/client.node).
//
// O deserializador resolve referências "use client" chamando os globais
// __webpack_require__ / __webpack_chunk_load__. Em vez de poluir/colidir com os globais
// do Next, compilamos o módulo com esses nomes como PARÂMETROS e injetamos um resolver
// nosso. Assim uma referência vinda do Flight só pode virar um componente que está no
// manifesto assinado — nunca um módulo arbitrário do host.
import vm from "node:vm";

const { createRequire } = process.getBuiltinModule("node:module");
const fs = process.getBuiltinModule("node:fs");
const path = process.getBuiltinModule("node:path");

const req = createRequire(import.meta.url);
const pkgDir = path.dirname(req.resolve("react-server-dom-webpack/package.json"));
const flavor = process.env.NODE_ENV === "production" ? "production" : "development";
const file = path.join(pkgDir, "cjs", `react-server-dom-webpack-client.node.${flavor}.js`);

export interface FlightClient {
  createFromReadableStream(
    stream: ReadableStream<Uint8Array>,
    options: { serverConsumerManifest: { moduleMap: unknown; serverModuleMap: null; moduleLoading: null } },
  ): Promise<unknown>;
}

/** id opaco → exports do "módulo" (populado por registerClientModule) */
const modules = new Map<string, unknown>();

const fn = vm.compileFunction(
  fs.readFileSync(file, "utf8"),
  ["exports", "require", "module", "__filename", "__dirname", "__webpack_require__", "__webpack_chunk_load__"],
  { filename: file },
);
const mod: { exports: Record<string, unknown> } = { exports: {} };
fn(
  mod.exports,
  createRequire(file),
  mod,
  file,
  path.dirname(file),
  (id: string) => {
    const m = modules.get(id);
    if (!m) throw new Error(`[remote:flight] referência de cliente desconhecida: ${id}`);
    return m;
  },
  () => Promise.resolve(), // sem chunks: cada componente remoto é um único artefato
);

export const flightClient = mod.exports as unknown as FlightClient;

export function registerClientModule(id: string, exports: unknown) {
  modules.set(id, exports);
}
