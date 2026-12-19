import "server-only";
import { cookies } from "next/headers";
import { CART_COOKIE, parseCartCookie } from "@checkout/cart-summary/sdk";

// O app lê o carrinho no servidor com a regra do dono do domínio (cart-summary), importada
// como pacote — a mesma validação que o componente usa no browser.
export async function getCart() {
  return parseCartCookie((await cookies()).get(CART_COOKIE)?.value);
}

export { countItems } from "@checkout/cart-summary/core";
