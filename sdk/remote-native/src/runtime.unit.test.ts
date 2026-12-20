import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import type { Manifest, VersionEntry } from "@poc/remote-runtime/manifest";
import { NativeRemoteRuntime } from "./runtime.js";

const art = { url: "x", integrity: "sha384-x", size: 1 };
const v = (version: string, extra: Partial<VersionEntry> = {}): VersionEntry => ({
  version,
  kind: "island",
  hydrate: false,
  publishedAt: 0,
  native: art,
  ...extra,
});
const comp = (versions: VersionEntry[], owner = "t") => ({
  owner,
  latest: versions[0]!.version,
  versions: Object.fromEntries(versions.map((e) => [e.version, e])),
});

function runtimeWith(components: Manifest["components"]) {
  const spki = generateKeyPairSync("ed25519").publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const rt = new NativeRemoteRuntime({ hubUrl: "http://hub", hubPublicKey: spki, storage: { read: async () => null, write: async () => {} }, shared: {} });
  rt.manifest = { schema: 2, registry: "http://hub", issuedAt: 1, expiresAt: Date.now() + 1e6, shared: {}, components };
  return rt;
}

describe("usagesOf: onde cada componente aparece no app", () => {
  const rt = runtimeWith({
    "home-screen": comp([v("1.0.0", { screen: { path: "/", title: "Início", order: 1 }, uses: { "promo-banner": "^2", recommendations: "^1" } })]),
    "orders-screen": comp([v("1.0.0", { screen: { path: "/pedidos", title: "Pedidos", order: 3 }, uses: { "buy-again": "^1" } })]),
    recommendations: comp([v("1.3.0", { uses: { "product-card": "^2" } })]),
    "buy-again": comp([v("1.1.0", { uses: { "product-card": "^2" } })]),
    "product-card": comp([v("2.4.0")]),
    "promo-banner": comp([v("2.3.0")]),
    "cart-badge": comp([v("1.9.0")]),
    // só web (sem bundle nativo): não entra
    "product-shelf": comp([{ ...v("1.11.2"), native: undefined, uses: { "product-card": "^2" } }]),
  });

  it("segue a árvore de <Remote> a partir de cada tela", () => {
    assert.deepEqual(rt.usagesOf("product-card"), [
      { where: "Início", path: "/", chain: ["home-screen", "recommendations", "product-card"] },
      { where: "Pedidos", path: "/pedidos", chain: ["orders-screen", "buy-again", "product-card"] },
    ]);
  });

  it("a própria tela e os lugares do app (cabeçalho)", () => {
    assert.deepEqual(rt.usagesOf("home-screen"), [{ where: "Início", path: "/", chain: ["home-screen"] }]);
  });

  it("componente fora de qualquer tela: vazio até o app montá-lo; o <Remote> registra sozinho", () => {
    assert.deepEqual(rt.usagesOf("cart-badge"), []);
    let events = 0;
    rt.subscribe(() => events++);
    rt.noteHostUsage("cart-badge", "Cabeçalho do app");
    rt.noteHostUsage("cart-badge", "Cabeçalho do app"); // mesmo lugar: não repete nem re-renderiza
    assert.deepEqual(rt.usagesOf("cart-badge"), [{ where: "Cabeçalho do app", chain: ["cart-badge"] }]);
    assert.equal(events, 1);
  });
});
