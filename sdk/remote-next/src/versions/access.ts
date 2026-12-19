import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Quem pode mexer nas versões deste micro front-end.
//   REMOTE_ADMIN_TOKEN definido → pede o token uma vez e guarda um cookie httpOnly derivado dele.
//   sem token em desenvolvimento → aberta (conveniência local).
//   sem token em produção → desligada: trocar versão em produção sem controle é um risco.

export const ADMIN_COOKIE = "remote_admin";
export type Access = "open" | "granted" | "login" | "disabled";

const adminToken = () => process.env.REMOTE_ADMIN_TOKEN?.trim() ?? "";
const proof = (token: string) => createHmac("sha256", token).update("remote-versions-admin").digest("base64url");

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function getAccess(): Promise<Access> {
  const token = adminToken();
  if (!token) return process.env.NODE_ENV === "production" ? "disabled" : "open";
  const cookie = (await cookies()).get(ADMIN_COOKIE)?.value;
  return cookie && safeEqual(cookie, proof(token)) ? "granted" : "login";
}

export async function assertCanEdit() {
  const access = await getAccess();
  if (access !== "open" && access !== "granted") throw new Error("[remote] sem permissão para alterar versões");
}

/** Confere o token digitado; se bater, grava o cookie de sessão de administração. */
export async function grantAccess(input: string): Promise<boolean> {
  const token = adminToken();
  if (!token || !safeEqual(proof(input.trim()), proof(token))) return false;
  (await cookies()).set(ADMIN_COOKIE, proof(token), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 3600,
  });
  return true;
}

export async function revokeAccess() {
  (await cookies()).delete(ADMIN_COOKIE);
}
