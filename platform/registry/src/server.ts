// CDN mínima do registry. Artefatos são imutáveis (versão + hash no nome) → cache eterno.
// O manifesto é o único recurso mutável → no-cache + ETag.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, "../storage/public");
const media = path.resolve(here, "../media"); // fotos do catálogo (CDN do registry)
const PORT = Number(process.env.PORT ?? 4001);
const TYPES: Record<string, string> = {
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".cjs": "text/javascript",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const isMedia = url.pathname.startsWith("/media/");
  const base = isMedia ? media : publicDir;
  const file = path.normalize(path.join(base, isMedia ? url.pathname.slice("/media".length) : url.pathname));
  if (!file.startsWith(base + path.sep)) return res.writeHead(403).end();

  res.setHeader("Access-Control-Allow-Origin", "*"); // artefatos são públicos; a confiança vem da assinatura+SRI
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  try {
    const body = await readFile(file);
    const isManifest = url.pathname === "/manifest.json";
    const etag = `"${createHash("sha1").update(body).digest("hex")}"`;
    res.setHeader("ETag", etag);
    // artefatos têm hash no nome (imutáveis); fotos e manifesto não
    res.setHeader(
      "Cache-Control",
      isManifest ? "no-cache" : isMedia ? "public, max-age=86400" : "public, max-age=31536000, immutable",
    );
    res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
    if (req.headers["if-none-match"] === etag) return res.writeHead(304).end();
    res.writeHead(200).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(PORT, () => console.log(`[registry] servindo storage/public em http://localhost:${PORT}`));
