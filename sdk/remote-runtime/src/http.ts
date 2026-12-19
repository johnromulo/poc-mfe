// HTTP do motor, independente do `fetch` do framework.
// O Next modifica o fetch global (cache, dedupe e, com Cache Components, promessas que
// ficam pendentes de propósito durante o pré-render). O motor faz I/O de infraestrutura
// (manifesto, artefatos, stream RSC) e precisa de semântica previsível → node:http(s).
const http = process.getBuiltinModule("node:http");
const https = process.getBuiltinModule("node:https");
const { Readable } = process.getBuiltinModule("node:stream");

export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array>;
  buffer(): Promise<Buffer>;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

export interface HttpRequestInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export function request(url: string, { method = "GET", headers = {}, body, signal }: HttpRequestInit = {}): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method, headers, signal }, (res) => {
      const readAll = () =>
        new Promise<Buffer>((ok, fail) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => ok(Buffer.concat(chunks)));
          res.on("error", fail);
        });
      const status = res.statusCode ?? 0;
      resolve({
        status,
        ok: status >= 200 && status < 300,
        headers: {
          get: (n) => {
            const v = res.headers[n.toLowerCase()];
            return Array.isArray(v) ? v.join(", ") : (v ?? null);
          },
        },
        get body() {
          return Readable.toWeb(res) as ReadableStream<Uint8Array>;
        },
        buffer: readAll,
        text: async () => (await readAll()).toString("utf8"),
        json: async () => JSON.parse((await readAll()).toString("utf8")) as unknown,
      });
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}
