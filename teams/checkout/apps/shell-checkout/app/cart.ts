import "server-only";
import { cookies } from "next/headers";
import { CART_COOKIE, SESSION_COOKIE, fetchServerCart, parseCartCookie } from "@checkout/cart-summary/sdk";

// O app lê o carrinho NO SERVIDOR (SSR) com a porta e a regra do dono do domínio (cart-summary):
// busca na API repassando a sessão do usuário; se a API não responder, cai no cookie.
export async function getCart() {
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE)?.value;
  const api = process.env.REMOTE_API_URL;
  if (session && api) {
    const items = await fetchServerCart({ baseUrl: api, session });
    if (items) return items;
  }
  return parseCartCookie(jar.get(CART_COOKIE)?.value);
}

export { countItems } from "@checkout/cart-summary/core";
