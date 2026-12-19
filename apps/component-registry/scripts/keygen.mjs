// Gera o par de chaves Ed25519 usado para assinar o manifesto.
// Em produção: a chave privada vive no CI/KMS; os hosts só conhecem a pública.
import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keysDir = path.join(root, "keys");
const privPath = path.join(keysDir, "registry.key");
const pubPath = path.join(keysDir, "registry.pub");

if (!existsSync(privPath)) {
  mkdirSync(keysDir, { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(privPath, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  writeFileSync(pubPath, publicKey.export({ type: "spki", format: "der" }).toString("base64"));
  console.log("[keygen] novo par Ed25519 gerado em keys/");
} else {
  console.log("[keygen] chaves já existem, mantendo");
}

// Entrega a chave pública para o(s) host(s) da POC.
const pub = readFileSync(pubPath, "utf8").trim();
const env = `REMOTE_REGISTRY_URL=http://localhost:4001\nREMOTE_RSC_URL=http://localhost:4002\nREMOTE_REGISTRY_PUBLIC_KEY=${pub}\n`;
for (const host of ["shell-home", "shell-checkout"]) {
  writeFileSync(path.resolve(root, `../${host}/.env.local`), env);
  console.log(`[keygen] chave pública escrita em apps/${host}/.env.local`);
}
