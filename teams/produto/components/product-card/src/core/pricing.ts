// Regra de preço do card. Pura: entra preço, sai decisão.
import { qualifiesForFreeShipping } from "@checkout/cart-summary/core";
import type { Installments } from "../contracts.js";

/** Parcelas sem juros oferecidas no card. */
export const MAX_INSTALLMENTS = 10;

export function installmentsFor(price: number): Installments {
  return { count: MAX_INSTALLMENTS, value: Math.round((price / MAX_INSTALLMENTS) * 100) / 100 };
}

/** O selo de frete grátis segue a mesma regra do carrinho (dono: cart-summary). */
export function showsFreeShipping(price: number, soldOut = false): boolean {
  return !soldOut && qualifiesForFreeShipping(price);
}
