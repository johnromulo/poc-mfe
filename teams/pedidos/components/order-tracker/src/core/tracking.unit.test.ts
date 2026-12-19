import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buyAgain } from "./history.js";
import { daysUntil, stepStates } from "./tracking.js";

describe("stepStates", () => {
  it("o que veio antes do status está feito, o status é o atual, o resto pendente", () => {
    assert.deepEqual(
      stepStates("shipped").map((s) => s.state),
      ["done", "done", "current", "pending", "pending"],
    );
  });
  it("entregue marca tudo como feito", () => {
    assert.ok(stepStates("delivered").every((s) => s.state === "done"));
  });
});

describe("daysUntil", () => {
  it("conta dias de calendário", () => {
    assert.equal(daysUntil(new Date(2026, 11, 21, 8), new Date(2026, 11, 19, 23)), 2);
    assert.equal(daysUntil(new Date(2026, 11, 19, 23), new Date(2026, 11, 19, 1)), 0);
  });
});

describe("buyAgain", () => {
  const p = (id: string, at: string) => ({ id, name: id, price: 1, image: `${id}.jpg`, lastBoughtAt: at });
  it("mais recente primeiro, sem repetir, respeitando o limite", () => {
    const out = buyAgain([p("a", "2026-01-01"), p("b", "2026-03-01"), p("a", "2026-02-01"), p("c", "2026-02-15")], 2);
    assert.deepEqual(out.map((x) => x.id), ["b", "c"]);
  });
});
