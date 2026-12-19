import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseRecommendationsParams, recommend } from "./recommendations.js";

const item = (id: string, price: number, stock: number) => ({ id, name: id, price, image: `${id}.jpg`, stock });

describe("recommend", () => {
  it("tira esgotados e repetidos, põe últimas unidades primeiro e depois o mais caro", () => {
    const out = recommend([item("a", 100, 10), item("b", 900, 2), item("c", 50, 0), item("a", 100, 10), item("d", 300, 7)]);
    assert.deepEqual(out.map((p) => p.id), ["b", "d", "a"]);
    assert.equal(out[0]!.stock, "last-units");
  });
  it("respeita limite e exclusões e não devolve o estoque cru", () => {
    const out = recommend([item("a", 100, 10), item("b", 900, 9), item("d", 300, 7)], { limit: 1, exclude: ["b"] });
    assert.deepEqual(out, [{ id: "d", name: "d", price: 300, image: "d.jpg", stock: "in-stock" }]);
  });
});

describe("parseRecommendationsParams", () => {
  it("ignora o que não tem formato", () => {
    assert.deepEqual(parseRecommendationsParams({ limit: "x", exclude: [1, "a"] }), { exclude: ["a"] });
    assert.deepEqual(parseRecommendationsParams(null), {});
  });
});
