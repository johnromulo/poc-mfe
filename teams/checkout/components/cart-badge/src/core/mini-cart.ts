// Regra do minicarrinho: o que cabe no flutuante. Contagem, totais e frete são do dono do
// carrinho (cart-summary/core); aqui só a decisão de quantas linhas mostrar.
import type { CartItem } from "@checkout/cart-summary/contracts";
import type { MiniCartPreview } from "../contracts.js";

export const MINI_CART_LINES = 3;

/** As primeiras `limit` linhas; `hidden` conta as UNIDADES que ficaram de fora (não as linhas). */
export function miniCartPreview(items: readonly CartItem[], limit = MINI_CART_LINES): MiniCartPreview {
  const lines = items.slice(0, Math.max(0, limit));
  const hidden = items.slice(lines.length).reduce((n, i) => n + i.qty, 0);
  return { lines, hidden };
}
