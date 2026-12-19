// Regra pura do carrinho. Sem React, sem window, sem cookie: entra dado, sai dado.
import type { AddToCartInput, CartItem, CartTotals } from "../contracts.js";

/** Frete grátis a partir deste subtotal (R$). Regra usada também pelo selo do product-card. */
export const FREE_SHIPPING_FROM = 299;
/** Frete fixo abaixo do mínimo (R$). */
export const SHIPPING_FEE = 24.9;
/** Quantidade máxima de um mesmo produto. */
export const MAX_QTY_PER_ITEM = 9;
/** Itens diferentes no carrinho (proteção do cookie). */
export const MAX_ITEMS = 50;

export function countItems(items: readonly CartItem[]): number {
  return items.reduce((n, i) => n + i.qty, 0);
}

export function subtotalOf(items: readonly CartItem[]): number {
  return round(items.reduce((s, i) => s + i.price * i.qty, 0));
}

export function qualifiesForFreeShipping(amount: number): boolean {
  return amount >= FREE_SHIPPING_FROM;
}

export function shippingFor(subtotal: number): number {
  return subtotal === 0 || qualifiesForFreeShipping(subtotal) ? 0 : SHIPPING_FEE;
}

export function totalsOf(items: readonly CartItem[]): CartTotals {
  const subtotal = subtotalOf(items);
  const shipping = shippingFor(subtotal);
  return {
    count: countItems(items),
    subtotal,
    shipping,
    total: round(subtotal + shipping),
    missingForFreeShipping: subtotal === 0 || shipping === 0 ? 0 : round(FREE_SHIPPING_FROM - subtotal),
  };
}

/** Soma ao item existente (mesmo id) ou acrescenta; respeita os limites. */
export function addItem(items: readonly CartItem[], input: AddToCartInput): CartItem[] {
  const found = items.find((i) => i.id === input.id);
  if (found) return setQuantity(items, input.id, found.qty + input.qty);
  if (items.length >= MAX_ITEMS || input.qty <= 0) return [...items];
  return [...items, { ...input, qty: clampQty(input.qty) }];
}

/** Troca a quantidade; zero ou menos remove o item. */
export function setQuantity(items: readonly CartItem[], id: string, qty: number): CartItem[] {
  if (qty <= 0) return items.filter((i) => i.id !== id);
  return items.map((i) => (i.id === id ? { ...i, qty: clampQty(qty) } : i));
}

/**
 * Valida o que veio de fora (cookie é entrada do usuário): descarta o que não tem o formato,
 * corta textos e limita quantidades. Nunca lança.
 */
export function sanitizeCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (i): i is CartItem =>
        !!i &&
        typeof i.id === "string" &&
        typeof i.name === "string" &&
        Number.isFinite(i.price) &&
        i.price >= 0 &&
        Number.isInteger(i.qty) &&
        i.qty > 0,
    )
    .slice(0, MAX_ITEMS)
    .map((i) => ({
      id: i.id.slice(0, 64),
      name: i.name.slice(0, 120),
      price: i.price,
      qty: clampQty(i.qty),
      ...(typeof i.image === "string" ? { image: i.image.slice(0, 120) } : {}),
    }));
}

function clampQty(qty: number): number {
  return Math.min(MAX_QTY_PER_ITEM, Math.max(1, Math.floor(qty)));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
