// Contratos do domínio carrinho: o formato do que entra e sai dos componentes. Só tipos.
// Este pacote é o dono do carrinho; product-card e cart-badge importam daqui numa versão fixa.

/** Um item no carrinho. `image` é a chave da foto no CDN do registry, nunca uma URL livre. */
export type CartItem = {
  readonly id: string;
  readonly name: string;
  /** preço unitário em reais */
  readonly price: number;
  readonly qty: number;
  readonly image?: string;
};

/** O que adicionar ao carrinho pede (mesmo formato do item). */
export type AddToCartInput = CartItem;

/** Props do componente publicado: os itens vêm do SSR (cookie lido pelo app). */
export type CartSummaryProps = { readonly initialItems?: readonly CartItem[] };

/** Resumo calculado pela regra (core) e desenhado pela view. */
export type CartTotals = {
  readonly count: number;
  readonly subtotal: number;
  readonly shipping: number;
  readonly total: number;
  /** quanto falta para o frete grátis (0 quando já tem) */
  readonly missingForFreeShipping: number;
};
