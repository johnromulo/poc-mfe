// Contratos do contador do carrinho. Só tipos.
import type { CartItem } from "@checkout/cart-summary/contracts";

/** `initialCount` vem do SSR (o app lê o carrinho) → sem "pulo" de 0 para N na hidratação. */
export type CartBadgeProps = { readonly initialCount?: number; readonly href?: string };

/** Linhas que o minicarrinho mostra (as primeiras) e quantos itens ficaram de fora. */
export type MiniCartPreview = {
  readonly lines: readonly CartItem[];
  readonly hidden: number;
};
