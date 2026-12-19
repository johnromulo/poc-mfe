import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createMemoryCartStore, parseCartCookie, serializeCart } from "./cart-store.js";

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
  it("avisa quem observa quando o carrinho muda", () => {
    const store = createMemoryCartStore();
    let seen = -1;
    store.subscribe((items) => (seen = items.length));
    store.write([item]);
    assert.equal(seen, 1);
  });
});
