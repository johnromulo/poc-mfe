// HTTP do motor, independente do `fetch` do framework.
// O Next modifica o fetch global (cache, dedupe e, com Cache Components, promessas que
// ficam pendentes de propósito durante o pré-render). O motor faz I/O de infraestrutura
// (manifesto, artefatos, stream RSC) e precisa de semântica previsível → node:http(s).
const http = process.getBuiltinModule("node:http");
const https = process.getBuiltinModule("node:https");
const { Readable } = process.getBuiltinModule("node:stream");

/**
 * @returns {Promise<{status:number, ok:boolean, headers:{get(n:string):string|null},
 *   body: ReadableStream, text():Promise<string>, json():Promise<any>, buffer():Promise<Buffer>}>}
 */
export function request(url, { method = "GET", headers = {}, body, signal } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method, headers, signal }, (res) => {
      const readAll = () =>
        new Promise((ok, fail) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => ok(Buffer.concat(chunks)));
          res.on("error", fail);
        });
      resolve({
        status: res.statusCode,
        ok: res.statusCode >= 200 && res.statusCode < 300,
        headers: { get: (n) => res.headers[n.toLowerCase()] ?? null },
        get body() {
          return Readable.toWeb(res);
        },
        buffer: readAll,
        text: async () => (await readAll()).toString("utf8"),
        json: async () => JSON.parse((await readAll()).toString("utf8")),
      });
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}
