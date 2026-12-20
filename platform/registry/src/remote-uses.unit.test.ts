import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { detectRemoteUses } from "./remote-uses.js";

const dir = mkdtempSync(path.join(tmpdir(), "uses-"));
const file = (n: string, code: string) => {
  const f = path.join(dir, n);
  writeFileSync(f, code);
  return f;
};

describe("detectRemoteUses: o uses sai do código, sem mapear à mão", () => {
  it("acha <Remote name> no JSX compilado (tsc e esbuild)", () => {
    const a = file(
      "a.js",
      `import { jsx as _jsx } from "react/jsx-runtime";
import { Remote, readData } from "@poc/remote-api";
export default () => _jsx(View, { renderCard: (p) => _jsx(Remote, { props: { id: p.id, name: p.name, x: { name: "nao-e-filho" } }, name: "product-card" }) });`,
    );
    const b = file("b.js", `import { Remote as R } from "@poc/remote-api";\nconst x = jsxs(R, { name: 'promo-banner' });\nconst y = createElement(R, { name: "recommendations", props: {} });`);
    assert.deepEqual([...detectRemoteUses([a, b]).names].sort(), ["product-card", "promo-banner", "recommendations"]);
  });

  it("ignora quem não importa o Remote do motor e outro componente chamado Remote", () => {
    const c = file("c.js", `import { Remote } from "./meu-remote.js";\n_jsx(Remote, { name: "x" });`);
    assert.deepEqual([...detectRemoteUses([c]).names], []);
  });

  it("nome dinâmico: avisa (o time declara em mfe.uses)", () => {
    const d = file("d.js", `import { Remote } from "@poc/remote-api";\n_jsx(Remote, { name: qual, props: {} });`);
    const r = detectRemoteUses([d], dir);
    assert.deepEqual([...r.names], []);
    assert.deepEqual(r.dynamic, ["d.js"]);
  });
});
