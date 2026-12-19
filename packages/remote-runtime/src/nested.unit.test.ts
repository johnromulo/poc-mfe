import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_NESTING, nestedBlockReason, nestedBoundaryProps } from "./client.js";

describe("nestedBlockReason", () => {
  it("corta o ciclo e mostra o caminho", () => {
    assert.equal(nestedBlockReason("a", ["a", "b"], true), "ciclo: a → b → a");
  });
  it("corta aninhamento fundo demais", () => {
    const chain = Array.from({ length: MAX_NESTING }, (_, i) => `c${i}`);
    assert.equal(nestedBlockReason("z", chain, true), `aninhamento acima de ${MAX_NESTING}`);
  });
  it("recusa filho não declarado em uses e libera o declarado", () => {
    assert.equal(nestedBlockReason("x", ["pai"], false), "não declarado em uses de pai");
    assert.equal(nestedBlockReason("x", ["pai"], true), null);
  });
});

describe("nestedBoundaryProps", () => {
  it("marca o fallback do ciclo para o Raio-X", () => {
    const p = nestedBoundaryProps("a", "b", undefined, "ciclo: a → b → a");
    assert.equal(p["data-remote-status"], "ciclo: a → b → a → fallback");
    assert.equal(p["data-remote-parent"], "b");
  });
});
