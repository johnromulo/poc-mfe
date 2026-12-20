import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VersionEntry } from "@poc/remote-runtime/manifest";
import { fingerprint, fingerprintMatches, validateCatalog, type Catalog } from "./rules.js";

const art = { url: "x", integrity: "sha384-x", size: 1 };
const web = (version: string, extra: Partial<VersionEntry> = {}): VersionEntry => ({ version, kind: "island", hydrate: false, publishedAt: 0, server: art, ...extra });
const both = (version: string) => web(version, { native: art });
const screen = (uses: Record<string, string>): VersionEntry => ({ version: "1.0.0", kind: "island", hydrate: false, publishedAt: 0, native: art, uses, screen: { path: "/", title: "Início" } });
const isNew = (n: string) => n === "home-screen";

describe("tela do app mobile: filhos precisam de bundle nativo", () => {
  it("aceita quando ao menos uma versão na faixa tem .native (as antigas, só web, ficam no histórico)", () => {
    const catalog: Catalog = {
      "promo-banner": { "2.0.0": web("2.0.0"), "2.2.0": web("2.2.0"), "2.3.0": both("2.3.0") },
      "home-screen": { "1.0.0": screen({ "promo-banner": "^2" }) },
    };
    assert.deepEqual(validateCatalog(catalog, isNew), []);
  });

  it("recusa quando nenhuma versão na faixa tem .native", () => {
    const catalog: Catalog = {
      "promo-banner": { "2.0.0": web("2.0.0"), "2.2.0": web("2.2.0") },
      "home-screen": { "1.0.0": screen({ "promo-banner": "^2" }) },
    };
    assert.match(validateCatalog(catalog, isNew).join(" "), /nenhuma versão dele nessa faixa tem bundle nativo/);
  });
});

describe("backfill nativo: única mudança aceita numa versão publicada", () => {
  const before = web("2.3.0");
  const seen = fingerprint(before);
  it("aceita quando a versão só ganhou o bundle nativo marcado como retroativo", () => {
    assert.equal(fingerprintMatches(seen, { ...before, native: art, nativeBackfill: true }), true);
  });
  it("recusa sem a marca de retroativo", () => {
    assert.equal(fingerprintMatches(seen, { ...before, native: art }), false);
  });
  it("aceita regerar o bundle retroativo (a web continua igual)", () => {
    const first = fingerprint({ ...before, native: art, nativeBackfill: true });
    const regenerated = { ...before, native: { ...art, integrity: "sha384-novo" }, nativeBackfill: true };
    assert.equal(fingerprintMatches(first, regenerated, true), true);
  });
  it("não deixa trocar o bundle nativo de uma versão que nasceu com ele", () => {
    const born = fingerprint({ ...before, native: art });
    assert.equal(fingerprintMatches(born, { ...before, native: { ...art, integrity: "sha384-novo" } }), false);
    assert.equal(fingerprintMatches(born, { ...before, native: { ...art, integrity: "sha384-novo" }, nativeBackfill: true }), false);
  });
  it("recusa se mudou qualquer outra coisa junto (ex.: o bundle da web)", () => {
    assert.equal(fingerprintMatches(seen, { ...before, server: { ...art, integrity: "sha384-outro" }, native: art, nativeBackfill: true }), false);
  });
});

