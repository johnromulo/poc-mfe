import "server-only";
import { cookies } from "next/headers";
import { CART_COOKIE, parseCartCookie } from "@remotes/cart-summary/sdk";

// O app lê o carrinho no servidor com a regra do dono do domínio (cart-summary), importada
// como pacote — a mesma validação que o componente usa no browser.
export async function getCart() {
  return parseCartCookie((await cookies()).get(CART_COOKIE)?.value);
}

export { countItems } from "@remotes/cart-summary/core";
