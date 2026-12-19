import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { stockLevel } from "./stock.js";

describe("stockLevel", () => {
  it("zero é esgotado, até 3 é últimas unidades, acima disso em estoque", () => {
    assert.equal(stockLevel(0), "sold-out");
    assert.equal(stockLevel(3), "last-units");
    assert.equal(stockLevel(4), "in-stock");
  });
});
