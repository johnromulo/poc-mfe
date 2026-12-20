// Verificações do motor nativo, em JS puro (rodam no Hermes, sem módulo nativo):
//  - assinatura Ed25519 do manifesto global do hub (a mesma chave pública dos apps web)
//  - SRI (sha384) de cada bundle antes de executar
import * as ed from "@noble/ed25519";
import { sha384, sha512 } from "@noble/hashes/sha2.js";

ed.hashes.sha512 = sha512;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buf = 0;
  let bits = 0;
  let i = 0;
  for (const ch of clean) {
    buf = (buf << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[i++] = (buf >> bits) & 0xff;
    }
  }
  return out.subarray(0, i);
}

export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b, c] = [bytes[i]!, bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (b === undefined ? "=" : B64[(n >> 6) & 63]!) + (c === undefined ? "=" : B64[n & 63]!);
  }
  return out;
}

/** Texto → bytes UTF-8 (sem depender de TextEncoder). */
export function utf8(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

/** Chave pública SPKI DER (base64), formato do .env dos apps → os 32 bytes da chave Ed25519. */
export function ed25519KeyFromSpki(spkiBase64: string): Uint8Array {
  const der = fromBase64(spkiBase64.trim());
  if (der.length < 32) throw new Error("[mfe] chave pública do hub inválida");
  return der.subarray(der.length - 32);
}

export function verifySignature(publicKey: Uint8Array, payload: string, signatureBase64: string): boolean {
  try {
    return ed.verify(fromBase64(signatureBase64), utf8(payload), publicKey);
  } catch {
    return false;
  }
}

/** Confere o SRI ("sha384-<base64>") do texto do bundle. */
export function matchesIntegrity(code: string, integrity: string): boolean {
  if (!integrity.startsWith("sha384-")) return false;
  return toBase64(sha384(utf8(code))) === integrity.slice("sha384-".length);
}
