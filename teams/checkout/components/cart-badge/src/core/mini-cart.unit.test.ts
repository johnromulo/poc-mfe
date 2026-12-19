import { test } from "node:test";
import assert from "node:assert/strict";
import { miniCartPreview } from "./mini-cart.js";
import { CART_BADGE_COPY } from "./copy.js";

const item = (id: string, qty: number) => ({ id, name: id, price: 10, qty });

test("mostra as primeiras linhas e conta as unidades que ficaram de fora", () => {
  const p = miniCartPreview([item("a", 1), item("b", 2), item("c", 1), item("d", 3), item("e", 1)], 3);
  assert.deepEqual(p.lines.map((l) => l.id), ["a", "b", "c"]);
  assert.equal(p.hidden, 4);
});

test("carrinho pequeno: tudo aparece, nada fica de fora", () => {
  const p = miniCartPreview([item("a", 2)]);
  assert.equal(p.lines.length, 1);
  assert.equal(p.hidden, 0);
});

test("carrinho vazio e limite inválido", () => {
  assert.deepEqual(miniCartPreview([]), { lines: [], hidden: 0 });
  assert.equal(miniCartPreview([item("a", 1)], -1).hidden, 1);
});

test("textos no singular e no plural", () => {
  assert.equal(CART_BADGE_COPY.items(1), "1 item");
  assert.equal(CART_BADGE_COPY.items(4), "4 itens");
  assert.equal(CART_BADGE_COPY.more(1), "+ 1 outro item");
  assert.equal(CART_BADGE_COPY.more(3), "+ 3 outros itens");
});
