// Servidor RSC do registry. Roda com `node --conditions=react-server`.
// O host faz POST com as props (JSON) e recebe o payload Flight em streaming.
// O código executado aqui é do PRÓPRIO time do registry (não do host): dados privados,
// tokens e regras de negócio ficam deste lado da fronteira.
import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { createElement, type ComponentType } from "react";
import { renderToPipeableStream } from "react-server-dom-webpack/server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rscDir = path.join(root, "storage/rsc");
const PORT = Number(process.env.RSC_PORT ?? 4002);
const MAX_BODY = 16 * 1024;
const ROUTE = /^\/rsc\/([a-z0-9-]+)\/([\w.-]+)$/;

type HttpError = Error & { status?: number; code?: string };

async function readBody(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error("props grandes demais"), { status: 413 });
    chunks.push(c);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}

createServer(async (req, res) => {
  const match = ROUTE.exec(new URL(req.url ?? "/", "http://x").pathname);
  if (req.method !== "POST" || !match) return res.writeHead(404).end();
  const [, name, file] = match as unknown as [string, string, string];
  const t0 = performance.now();
  try {
    const props = await readBody(req);
    if (typeof props !== "object" || Array.isArray(props) || props === null) throw Object.assign(new Error("props inválidas"), { status: 400 });

    // arquivos são imutáveis (hash no nome) → o cache de módulos do Node serve de cache de código
    const mod = (await import(pathToFileURL(path.join(rscDir, name, `${file}.mjs`)).href)) as { default: ComponentType<Record<string, unknown>> };
    const clientManifest = JSON.parse(await readFile(path.join(rscDir, "client-manifest.json"), "utf8")) as unknown;

    res.writeHead(200, { "Content-Type": "text/x-component; charset=utf-8", "Cache-Control": "no-store" });
    const { pipe } = renderToPipeableStream(createElement(mod.default, props as Record<string, unknown>), clientManifest, {
      onError(err: unknown) {
        console.error(`[rsc] ${name}:`, err);
        return "remote-rsc-error"; // digest: não vaza a mensagem para fora
      },
    });
    pipe(res);
    res.on("finish", () => console.log(`[rsc] ${name}/${file} streamado em ${(performance.now() - t0).toFixed(0)}ms`));
  } catch (e) {
    const err = e as HttpError;
    console.error(`[rsc] ${name}:`, err.message);
    if (!res.headersSent) res.writeHead(err.status ?? (err.code === "ERR_MODULE_NOT_FOUND" ? 404 : 500)).end();
  }
}).listen(PORT, () => console.log(`[rsc] servidor RSC do registry em http://localhost:${PORT}`));
