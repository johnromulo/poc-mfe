// API MOCK dos backends dos times (só para a POC): dados fixos em JSON + estado em memória
// enquanto o processo roda. Reiniciou → o estado volta ao início.
//   GET    /health
//   GET    /catalog/products?category=treino     catálogo (time produto)  — dados fixos
//   GET    /orders/latest  ·  /orders/history    pedidos (time pedidos)   — dados fixos (datas relativas a agora)
//   GET    /cart                                 carrinho (time checkout) — estado por sessão
//   PUT    /cart            { items }            substitui (a regra roda no componente; aqui só valida)
//   DELETE /cart                                 esvazia
// Sessão do carrinho: cookie `mfe_session` (o navegador manda com credentials: "include"; o SSR
// do app repassa o valor no header `x-mfe-session`). O carrinho é validado com a MESMA regra do
// componente (sanitizeCart do @checkout/cart-summary): front e backend dividem o contrato.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sanitizeCart, totalsOf } from "@checkout/cart-summary/core";
import type { CartItem } from "@checkout/cart-summary/contracts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT ?? 4500);
const ORIGINS = new Set((process.env.MOCK_API_ORIGINS ?? "http://localhost:3000,http://localhost:3001,http://localhost:3002").split(","));
const LATENCY_MS = Number(process.env.MOCK_API_LATENCY_MS ?? 120);
const SESSION_COOKIE = "mfe_session";
const DAY = 86_400_000;

type CatalogItem = { id: string; name: string; price: number; image: string; stock: number };
const catalog = JSON.parse(readFileSync(path.join(root, "data/catalog.json"), "utf8")) as Record<string, CatalogItem[]>;
const orders = JSON.parse(readFileSync(path.join(root, "data/orders.json"), "utf8")) as {
  latest: Record<string, unknown> & { placedDaysAgo: number; etaInDays: number };
  purchased: Array<Record<string, unknown> & { daysAgo: number }>;
};

/** Estado em memória: sessão → carrinho. */
const carts = new Map<string, CartItem[]>();

const log = (...a: unknown[]) => console.log("[api]", ...a);

function cors(req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-mfe-session, authorization");
}

function sessionOf(req: IncomingMessage, res: ServerResponse): string {
  const fromHeader = String(req.headers["x-mfe-session"] ?? "");
  const fromCookie = /(?:^|;\s*)mfe_session=([\w-]+)/.exec(String(req.headers.cookie ?? ""))?.[1] ?? "";
  const id = /^[\w-]{8,64}$/.test(fromHeader) ? fromHeader : fromCookie;
  if (id) return id;
  const fresh = randomUUID();
  // localhost: o cookie vale para todas as portas (apps :3000/:3001/:3002 e a API)
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${fresh}; Path=/; Max-Age=604800; SameSite=Lax; HttpOnly`);
  return fresh;
}

async function body(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length;
    if (size > 64 * 1024) throw Object.assign(new Error("corpo grande demais"), { status: 413 });
    chunks.push(c);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}

const json = (res: ServerResponse, status: number, data: unknown) =>
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(data));

createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const url = new URL(req.url ?? "/", "http://x");
  const where = req.headers.origin ? "browser" : "servidor";
  try {
    await new Promise((r) => setTimeout(r, LATENCY_MS)); // latência de uma API de verdade
    if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true, sessions: carts.size });

    if (req.method === "GET" && url.pathname === "/catalog/products") {
      const category = url.searchParams.get("category");
      const items = category ? (catalog[category] ?? []) : Object.values(catalog).flat();
      log(`GET catálogo ${category ?? "(tudo)"} → ${items.length} itens (${where})`);
      return json(res, 200, { items });
    }

    if (req.method === "GET" && url.pathname === "/orders/latest") {
      const now = Date.now();
      const { placedDaysAgo, etaInDays, ...rest } = orders.latest;
      log(`GET pedido mais recente (${where})`);
      return json(res, 200, {
        order: { ...rest, placedAt: new Date(now - placedDaysAgo * DAY).toISOString(), eta: new Date(now + etaInDays * DAY).toISOString() },
      });
    }

    if (req.method === "GET" && url.pathname === "/orders/history") {
      const now = Date.now();
      log(`GET histórico de compras (${where})`);
      return json(res, 200, {
        items: orders.purchased.map(({ daysAgo, ...p }) => ({ ...p, lastBoughtAt: new Date(now - daysAgo * DAY).toISOString() })),
      });
    }

    if (url.pathname === "/cart") {
      const session = sessionOf(req, res);
      if (req.method === "GET") {
        const items = carts.get(session) ?? [];
        log(`GET carrinho ${session.slice(0, 8)} → ${totalsOf(items).count} itens (${where})`);
        return json(res, 200, { items, totals: totalsOf(items) });
      }
      if (req.method === "PUT") {
        const items = sanitizeCart((await body(req) as { items?: unknown }).items);
        carts.set(session, items);
        log(`PUT carrinho ${session.slice(0, 8)} → ${totalsOf(items).count} itens (${where})`);
        return json(res, 200, { items, totals: totalsOf(items) });
      }
      if (req.method === "DELETE") {
        carts.delete(session);
        log(`DELETE carrinho ${session.slice(0, 8)} (${where})`);
        return json(res, 200, { items: [], totals: totalsOf([]) });
      }
    }
    json(res, 404, { error: "rota não existe na API mock" });
  } catch (e) {
    const err = e as Error & { status?: number };
    json(res, err.status ?? 500, { error: err.message });
  }
}).listen(PORT, () => log(`API mock em http://localhost:${PORT} (catálogo, pedidos e carrinho em memória)`));
