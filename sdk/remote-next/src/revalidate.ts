import "server-only";
import { createPublicKey, verify } from "node:crypto";
import { revalidateTag } from "next/cache";
import { registry } from "./registry.js";
import { prefetchSkeletons } from "./skeleton.js";

/**
 * Route Handler do webhook de publicação. O registry assina o corpo com a MESMA chave
 * Ed25519 do manifesto; sem assinatura válida, nada é invalidado.
 *   app/api/remote-revalidate/route.ts →  export const POST = createRevalidateHandler();
 */
export function createRevalidateHandler() {
  const publicKey = createPublicKey({
    key: Buffer.from(process.env.REMOTE_REGISTRY_PUBLIC_KEY!, "base64"),
    format: "der",
    type: "spki",
  });
  let lastIssuedAt = 0;

  return async function POST(req: Request) {
    const body = await req.text();
    const signature = req.headers.get("x-registry-signature") ?? "";
    if (!verify(null, Buffer.from(body), publicKey, Buffer.from(signature, "base64"))) {
      return Response.json({ ok: false, error: "assinatura inválida" }, { status: 401 });
    }
    const { issuedAt, changed } = JSON.parse(body) as { issuedAt: number; changed: string[] };
    if (issuedAt <= lastIssuedAt || Date.now() - issuedAt > 60_000) {
      return Response.json({ ok: false, error: "evento antigo/replay" }, { status: 409 });
    }
    lastIssuedAt = issuedAt;
    await registry.refresh(); // manifesto novo já, sem esperar o TTL
    // expire: 0 → próxima request já renderiza a versão nova (webhook não tem updateTag)
    for (const name of changed) revalidateTag(`remote:${name}`, { expire: 0 });
    // já deixa no projeto o esqueleto das versões novas (a próxima página não espera a rede)
    void prefetchSkeletons(changed);
    return Response.json({ ok: true, revalidated: changed });
  };
}
