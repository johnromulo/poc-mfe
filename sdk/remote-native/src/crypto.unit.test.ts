import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { ed25519KeyFromSpki, fromBase64, matchesIntegrity, toBase64, utf8, verifySignature } from "./crypto.js";

describe("crypto do motor nativo (mesmo formato do hub)", () => {
  it("confere a assinatura Ed25519 com a chave SPKI do .env", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const spki = publicKey.export({ format: "der", type: "spki" }).toString("base64");
    const payload = JSON.stringify({ ok: "ção ✓" });
    const sig = sign(null, Buffer.from(payload), privateKey).toString("base64");
    const key = ed25519KeyFromSpki(spki);
    assert.equal(verifySignature(key, payload, sig), true);
    assert.equal(verifySignature(key, payload + " ", sig), false);
  });

  it("SRI sha384 igual ao do registry", () => {
    const code = 'module.exports = "olá 🌱";';
    const sri = "sha384-" + createHash("sha384").update(code).digest("base64");
    assert.equal(matchesIntegrity(code, sri), true);
    assert.equal(matchesIntegrity(code + ";", sri), false);
  });

  it("base64 e UTF-8 sem APIs do browser", () => {
    const bytes = utf8("açaí 🍧");
    assert.deepEqual(Buffer.from(bytes), Buffer.from("açaí 🍧"));
    assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
    assert.equal(toBase64(Uint8Array.from([1, 2])), Buffer.from([1, 2]).toString("base64"));
  });
});
