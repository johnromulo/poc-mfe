import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { placeModes, slotLoading, type EffectiveLoading } from "./loading.js";
import { scanSlots } from "./slot-scan.js";

const appCache: EffectiveLoading = { mode: "cache", cacheLife: "minutes", configured: true };
const appBlocking: EffectiveLoading = { mode: "blocking", cacheLife: "minutes", configured: true };

test("sem load no uso, vale o padrão do app", () => {
  assert.deepEqual(slotLoading(appCache, {}, "ppr"), { mode: "cache", cacheLife: "minutes", source: "padrão do app" });
});

test("load e revalidate do uso ganham do padrão", () => {
  assert.deepEqual(slotLoading(appCache, { load: "cache", revalidate: "hours" }, "ppr"), { mode: "cache", cacheLife: "hours", source: "código" });
  assert.equal(slotLoading(appCache, { load: "streaming" }, "ppr").mode, "streaming");
  assert.equal(slotLoading(appBlocking, { load: "streaming" }, "dynamic").mode, "streaming");
});

test("perRequest é sempre streaming, mesmo com load cache", () => {
  assert.deepEqual(slotLoading(appCache, { load: "cache", perRequest: true }, "ppr"), { mode: "streaming", cacheLife: "minutes", source: "por usuário" });
});

test("modo que o app não suporta cai no padrão", () => {
  assert.deepEqual(slotLoading(appBlocking, { load: "cache" }, "dynamic"), { mode: "blocking", cacheLife: "minutes", source: "padrão do app" });
});

test("scanSlots lê os usos do código, com rota, modo e linha", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "slots-"));
  mkdirSync(path.join(dir, "app", "(loja)", "ofertas"), { recursive: true });
  writeFileSync(
    path.join(dir, "app", "page.tsx"),
    `// cada <RemoteSlot> pode declarar load
export default function P() {
  return <>
    <RemoteSlot name="promo-banner" load="cache" revalidate="hours" props={{ title: "a > b" }} />
    <RemoteSlot
      name="product-shelf"
      fallback={<Fallback>Não deu: tente "de novo"</Fallback>}
      load="streaming"
    />
    <RemoteSlot name="cart-badge" perRequest props={{}} />
  </>;
}`,
  );
  writeFileSync(path.join(dir, "app", "(loja)", "ofertas", "page.tsx"), `const x = <RemoteSlot name="recommendations" />;`);
  const u = scanSlots(dir, "/loja");
  assert.deepEqual(
    u.map((s) => [s.route, s.name, s.load, s.revalidate, s.perRequest, s.line]),
    [
      ["/loja", "promo-banner", "cache", "hours", undefined, 4],
      ["/loja", "product-shelf", "streaming", undefined, undefined, 5],
      ["/loja", "cart-badge", undefined, undefined, true, 10],
      ["/loja/ofertas", "recommendations", undefined, undefined, undefined, 1],
    ],
  );
});

test("escolha da tela para o local ganha do código e do padrão", () => {
  const places = { "home.banner": { load: "streaming" as const } };
  assert.deepEqual(slotLoading(appCache, { place: "home.banner", load: "cache" }, "ppr", places), { mode: "streaming", cacheLife: "minutes", source: "tela" });
  // outro local, sem escolha na tela: segue o código
  assert.equal(slotLoading(appCache, { place: "home.outro", load: "streaming" }, "ppr", places).source, "código");
});

test("escolha da tela que o local não aceita é ignorada", () => {
  const places = { "home.carrinho": { load: "cache" as const }, "home.x": { load: "blocking" as const } };
  assert.equal(slotLoading(appCache, { place: "home.carrinho", perRequest: true }, "ppr", places).mode, "streaming");
  assert.deepEqual(slotLoading(appCache, { place: "home.x" }, "ppr", places), { mode: "cache", cacheLife: "minutes", source: "padrão do app" });
});

test("modos aceitos por local, com motivo para os bloqueados", () => {
  const ppr = placeModes({}, "ppr");
  assert.deepEqual([ppr.streaming.ok, ppr.cache.ok, ppr.blocking.ok], [true, true, false]);
  assert.match(ppr.blocking.reason!, /Cache Components/);
  const dyn = placeModes({}, "dynamic");
  assert.deepEqual([dyn.streaming.ok, dyn.cache.ok, dyn.blocking.ok], [true, false, true]);
  const user = placeModes({ perRequest: true }, "ppr");
  assert.deepEqual([user.streaming.ok, user.cache.ok, user.blocking.ok], [true, false, false]);
  assert.match(user.cache.reason!, /depende do usuário/);
});
