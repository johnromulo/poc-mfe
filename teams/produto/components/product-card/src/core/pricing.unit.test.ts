import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { installmentsFor, pixPriceFor, showsFreeShipping } from "./pricing.js";

describe("installmentsFor", () => {
  it("parcela em 10x sem juros", () => {
    assert.deepEqual(installmentsFor(399.9), { count: 10, value: 39.99 });
    assert.deepEqual(installmentsFor(249), { count: 10, value: 24.9 });
  });
});

describe("pixPriceFor", () => {
  it("10% de desconto no Pix, arredondado em centavos", () => {
    assert.equal(pixPriceFor(399.9), 359.91);
    assert.equal(pixPriceFor(149), 134.1);
  });
});

describe("showsFreeShipping", () => {
  it("segue a regra de frete do carrinho e some quando esgotado", () => {
    assert.equal(showsFreeShipping(299), true);
    assert.equal(showsFreeShipping(249), false);
    assert.equal(showsFreeShipping(899, true), false);
  });
});
