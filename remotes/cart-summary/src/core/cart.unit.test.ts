import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addItem, countItems, MAX_QTY_PER_ITEM, sanitizeCart, setQuantity, shippingFor, totalsOf } from "./cart.js";

const tenis = { id: "tenis", name: "Tênis", price: 399.9, qty: 1 };
const vaso = { id: "vaso", name: "Vaso", price: 79.9, qty: 2 };

describe("totalsOf", () => {
  it("soma itens, subtotal e frete grátis a partir de R$ 299", () => {
    assert.deepEqual(totalsOf([tenis, vaso]), { count: 3, subtotal: 559.7, shipping: 0, total: 559.7, missingForFreeShipping: 0 });
  });
  it("cobra frete abaixo do mínimo e diz quanto falta", () => {
    assert.deepEqual(totalsOf([vaso]), { count: 2, subtotal: 159.8, shipping: 24.9, total: 184.7, missingForFreeShipping: 139.2 });
  });
  it("carrinho vazio não tem frete", () => {
    assert.equal(shippingFor(0), 0);
  });
});

describe("addItem", () => {
  it("soma na quantidade do mesmo produto", () => {
    assert.equal(addItem([tenis], { ...tenis, qty: 2 })[0]!.qty, 3);
  });
  it("não passa do máximo por item", () => {
    assert.equal(addItem([tenis], { ...tenis, qty: 50 })[0]!.qty, MAX_QTY_PER_ITEM);
  });
  it("acrescenta produto novo", () => {
    assert.equal(countItems(addItem([tenis], vaso)), 3);
  });
});

describe("setQuantity", () => {
  it("zero remove o item", () => {
    assert.deepEqual(setQuantity([tenis, vaso], "tenis", 0), [vaso]);
  });
});

describe("sanitizeCart", () => {
  it("descarta o que não tem formato de item e não lança", () => {
    assert.deepEqual(sanitizeCart([tenis, { id: 1 }, null, { ...vaso, qty: -1 }]), [tenis]);
    assert.deepEqual(sanitizeCart("lixo"), []);
  });
});
