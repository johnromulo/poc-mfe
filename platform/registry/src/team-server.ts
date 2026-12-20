// O AMBIENTE DE UM TIME (na POC, um processo por time; na empresa, a CDN + o serviço do time).
// Roda com `node --conditions=react-server dist/team-server.js --team <time>`.
//   GET  /manifest.json              manifesto do time (assinado com a chave do time)
//   GET  /c/<nome>/<arquivo>         artefatos imutáveis (o hub guarda cópia em cache)
//   POST /rsc/<nome>/<arquivo>       Server Component do time → stream Flight
//   POST /data/<contrato>/<arquivo>  loader de dados do time → JSON
// Os segredos do time (token do catálogo etc.) e os dados crus ficam aqui: o hub só repassa.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { createElement, type ComponentType } from "react";
import { renderToPipeableStream } from "react-server-dom-webpack/server";
import { restoreTeamSeed, STORAGE_DIR } from "./seed.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, "../..");
const TEAM = (() => {
  const i = process.argv.indexOf("--team");
  const t = i === -1 ? undefined : process.argv[i + 1];
  if (!t || !/^[a-z0-9-]+$/.test(t)) throw new Error("use --team <time>");
  return t;
})();
const teamEnv = path.join(repo, "teams", TEAM, ".env");
if (existsSync(teamEnv)) process.loadEnvFile(teamEnv);
const URL_ = process.env.TEAM_REGISTRY_URL;
if (!URL_) throw new Error(`teams/${TEAM}/.env sem TEAM_REGISTRY_URL`);
const PORT = Number(new URL(URL_).port);
const storage = path.join(STORAGE_DIR, "teams", TEAM);
// clone novo: serve as versões já publicadas (histórico versionado em seed/)
restoreTeamSeed(TEAM);
const publicDir = path.join(storage, "public");
const rscDir = path.join(storage, "rsc");
const MAX_BODY = 16 * 1024;
const RSC_ROUTE = /^\/rsc\/([a-z0-9-]+)\/([\w.-]+)$/;
const DATA_ROUTE = /^\/data\/([a-z0-9.-]+)\/([\w.-]+)$/;
const TYPES: Record<string, string> = { ".json": "application/json", ".mjs": "text/javascript", ".cjs": "text/javascript", ".js": "text/javascript", ".css": "text/css; charset=utf-8" };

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

function asObject(v: unknown): Record<string, unknown> {
  if (typeof v !== "object" || Array.isArray(v) || v === null) throw Object.assign(new Error("params inválidos"), { status: 400 });
  return v as Record<string, unknown>;
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  const file = path.normalize(path.join(publicDir, pathname));
  if (!file.startsWith(publicDir + path.sep)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    const etag = `"${createHash("sha1").update(body).digest("hex")}"`;
    res.setHeader("ETag", etag);
    res.setHeader("Cache-Control", pathname === "/manifest.json" ? "no-cache" : "public, max-age=31536000, immutable");
    res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.headers["if-none-match"] === etag) return res.writeHead(304).end();
    res.writeHead(200).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}

async function serveRsc(req: IncomingMessage, res: ServerResponse, name: string, file: string) {
  const t0 = performance.now();
  try {
    const props = asObject(await readBody(req));
    // arquivos são imutáveis (hash no nome) → o cache de módulos do Node serve de cache de código
    const mod = (await import(pathToFileURL(path.join(rscDir, name, `${file}.mjs`)).href)) as { default: ComponentType<Record<string, unknown>> };
    const clientManifest = JSON.parse(await readFile(path.join(rscDir, "client-manifest.json"), "utf8")) as unknown;
    res.writeHead(200, { "Content-Type": "text/x-component; charset=utf-8", "Cache-Control": "no-store" });
    const { pipe } = renderToPipeableStream(createElement(mod.default, props), clientManifest, {
      onError(err: unknown) {
        console.error(`[${TEAM}:rsc] ${name}:`, err);
        return "remote-rsc-error"; // digest: não vaza a mensagem para fora
      },
    });
    pipe(res);
    res.on("finish", () => console.log(`[${TEAM}:rsc] ${name}/${file} em ${(performance.now() - t0).toFixed(0)}ms`));
  } catch (e) {
    const err = e as HttpError;
    console.error(`[${TEAM}:rsc] ${name}:`, err.message);
    if (!res.headersSent) res.writeHead(err.status ?? (err.code === "ERR_MODULE_NOT_FOUND" ? 404 : 500)).end();
  }
}

async function serveData(req: IncomingMessage, res: ServerResponse, contract: string, file: string) {
  const t0 = performance.now();
  try {
    const params = asObject(await readBody(req));
    const mod = (await import(pathToFileURL(path.join(rscDir, "data", contract, `${file}.mjs`)).href)) as {
      default: (p: Record<string, unknown>) => Promise<unknown>;
    };
    const body = JSON.stringify(await mod.default(params));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(body);
    console.log(`[${TEAM}:data] ${contract}/${file} em ${(performance.now() - t0).toFixed(0)}ms`);
  } catch (e) {
    const err = e as HttpError;
    console.error(`[${TEAM}:data] ${contract}:`, err.message);
    if (!res.headersSent) res.writeHead(err.status ?? (err.code === "ERR_MODULE_NOT_FOUND" ? 404 : 500)).end();
  }
}

createServer(async (req, res) => {
  const pathname = new URL(req.url ?? "/", "http://x").pathname;
  if (req.method === "GET") return serveStatic(req, res, pathname);
  if (req.method === "POST") {
    const rsc = RSC_ROUTE.exec(pathname);
    if (rsc) return serveRsc(req, res, rsc[1]!, rsc[2]!);
    const data = DATA_ROUTE.exec(pathname);
    if (data) return serveData(req, res, data[1]!, data[2]!);
  }
  res.writeHead(404).end();
}).listen(PORT, () => console.log(`[${TEAM}] ambiente do time em ${URL_} (manifesto, artefatos, RSC e loaders)`));
