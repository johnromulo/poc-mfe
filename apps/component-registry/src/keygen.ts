// Gera o par de chaves Ed25519 que assina o manifesto e o token da tela de versões.
// Em produção: a chave privada vive no CI/KMS; os hosts só conhecem a pública, e o token
// de administração vem do cofre de segredos de cada micro front-end.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keysDir = path.join(root, "keys");
const privPath = path.join(keysDir, "registry.key");
const pubPath = path.join(keysDir, "registry.pub");
const adminPath = path.join(keysDir, "admin.token");

mkdirSync(keysDir, { recursive: true });
if (!existsSync(privPath)) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(privPath, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  writeFileSync(pubPath, publicKey.export({ type: "spki", format: "der" }).toString("base64"));
  console.log("[keygen] novo par Ed25519 gerado em keys/");
} else {
  console.log("[keygen] chaves já existem, mantendo");
}
if (!existsSync(adminPath)) {
  writeFileSync(adminPath, randomBytes(18).toString("base64url"), { mode: 0o600 });
  console.log("[keygen] token da tela de versões gerado em keys/admin.token");
}

// Entrega a chave pública (e o token de administração) para os hosts da POC.
const pub = readFileSync(pubPath, "utf8").trim();
const admin = readFileSync(adminPath, "utf8").trim();
const env = [
  "REMOTE_REGISTRY_URL=http://localhost:4001",
  "REMOTE_RSC_URL=http://localhost:4002",
  `REMOTE_REGISTRY_PUBLIC_KEY=${pub}`,
  `REMOTE_ADMIN_TOKEN=${admin}`,
  "",
].join("\n");
for (const host of ["shell-home", "shell-checkout"]) {
  writeFileSync(path.resolve(root, `../${host}/.env.local`), env);
  console.log(`[keygen] apps/${host}/.env.local atualizado`);
}
