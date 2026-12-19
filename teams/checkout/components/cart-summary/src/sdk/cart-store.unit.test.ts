import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createApiCartStore, createMemoryCartStore, fetchServerCart, parseCartCookie, serializeCart } from "./cart-store.js";

const item = { id: "tenis", name: "Tênis", price: 399.9, qty: 1 };

describe("parseCartCookie", () => {
  it("lê o cookie codificado e o já decodificado", () => {
    assert.deepEqual(parseCartCookie(serializeCart([item])), [item]);
    assert.deepEqual(parseCartCookie(JSON.stringify([item])), [item]);
  });
  it("cookie inválido vira carrinho vazio", () => {
    assert.deepEqual(parseCartCookie("%%%"), []);
    assert.deepEqual(parseCartCookie(undefined), []);
  });
});

describe("createMemoryCartStore", () => {
  it("avisa quem observa quando o carrinho muda", async () => {
    const store = createMemoryCartStore();
    let seen = -1;
    store.subscribe((items) => (seen = items.length));
    await store.write([item]);
    assert.equal(seen, 1);
  });
});

/** API falsa: guarda o carrinho em memória e registra as chamadas. */
function fakeApi() {
  let saved: unknown[] = [];
  const calls: string[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url} ${init?.credentials ?? ""}`.trim());
    if (init?.method === "PUT") saved = (JSON.parse(String(init.body)) as { items: unknown[] }).items;
    return new Response(JSON.stringify({ items: saved }), { status: 200 });
  }) as typeof fetch;
  return { fetchImpl, calls };
}

describe("createApiCartStore", () => {
  it("grava e lê pela API, com o cookie de sessão (credentials include)", async () => {
    const api = fakeApi();
    const store = createApiCartStore({ baseUrl: "http://api", fetchImpl: api.fetchImpl, mirrorCookie: false });
    (globalThis as { window?: unknown }).window = { dispatchEvent() {} };
    await store.write([item, { ...item, id: "x", qty: -1 }]); // o inválido é descartado antes de sair
    assert.deepEqual(await store.read(), [item]);
    assert.deepEqual(api.calls, ["PUT http://api/cart include", "GET http://api/cart include"]);
  });
});

describe("fetchServerCart", () => {
  it("repassa a sessão e cai para null se a API falhar", async () => {
    let header = "";
    const ok = (async (_: string, init?: RequestInit) => {
      header = new Headers(init?.headers).get("x-mfe-session") ?? "";
      return new Response(JSON.stringify({ items: [item] }));
    }) as typeof fetch;
    assert.deepEqual(await fetchServerCart({ baseUrl: "http://api", session: "s-12345678", fetchImpl: ok }), [item]);
    assert.equal(header, "s-12345678");
    const down = (async () => {
      throw new Error("ECONNREFUSED");
    }) as typeof fetch;
    assert.equal(await fetchServerCart({ baseUrl: "http://api", session: "s", fetchImpl: down }), null);
  });
});
