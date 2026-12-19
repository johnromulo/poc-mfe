import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findCycle, satisfies } from "./manifest.js";

describe("satisfies", () => {
  it("^ aceita a mesma major a partir da base", () => {
    assert.equal(satisfies("2.1.0", "^2"), true);
    assert.equal(satisfies("2.0.0", "^2.1.0"), false);
    assert.equal(satisfies("3.0.0", "^2"), false);
  });
  it("versão parcial, exata, ~ e >=", () => {
    assert.equal(satisfies("1.6.0", "1"), true);
    assert.equal(satisfies("1.6.2", "1.6"), true);
    assert.equal(satisfies("1.6.2", "1.6.0"), false);
    assert.equal(satisfies("1.6.9", "~1.6.0"), true);
    assert.equal(satisfies("1.7.0", "~1.6.0"), false);
    assert.equal(satisfies("2.0.0", ">=1.4.0"), true);
    assert.equal(satisfies("9.9.9", "*"), true);
  });
});

describe("findCycle", () => {
  it("acha A → B → A e devolve o caminho fechado", () => {
    assert.deepEqual(findCycle({ a: ["b"], b: ["a"] }), ["a", "b", "a"]);
  });
  it("acha ciclo indireto e ignora o que é só compartilhado", () => {
    assert.deepEqual(findCycle({ a: ["b", "c"], b: ["c"], c: ["d"], d: ["b"] }), ["b", "c", "d", "b"]);
    assert.equal(findCycle({ a: ["c"], b: ["c"], c: [] }), null);
  });
});
