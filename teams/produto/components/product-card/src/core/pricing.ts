// Regra de preço do card. Pura: entra preço, sai decisão.
import { qualifiesForFreeShipping } from "@checkout/cart-summary/core";
import type { Installments } from "../contracts.js";

/** Parcelas sem juros oferecidas no card. */
export const MAX_INSTALLMENTS = 10;

export function installmentsFor(price: number): Installments {
  return { count: MAX_INSTALLMENTS, value: Math.round((price / MAX_INSTALLMENTS) * 100) / 100 };
}

/** 2.5.0: desconto no Pix (regra do time de produto, a mesma na web e no app). */
export const PIX_DISCOUNT = 0.1;

export function pixPriceFor(price: number): number {
  return Math.round(price * (1 - PIX_DISCOUNT) * 100) / 100;
}

/** O selo de frete grátis segue a mesma regra do carrinho (dono: cart-summary). */
export function showsFreeShipping(price: number, soldOut = false): boolean {
  return !soldOut && qualifiesForFreeShipping(price);
}
