"use client";

// Composição publicada: view (contador + minicarrinho flutuante) + regra do dono do carrinho
// (cart-summary/core: contagem, totais, frete) + regra do minicarrinho (core: linhas) + porta do
// carrinho (adaptador da API). Uma versão = view e regra juntas.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { countItems, totalsOf } from "@checkout/cart-summary/core";
import type { CartItem } from "@checkout/cart-summary/contracts";
import { createApiCartStore } from "@checkout/cart-summary/sdk";
import { apiUrl, mediaUrl } from "@poc/commerce";
import type { CartBadgeProps } from "./contracts.js";
import { miniCartPreview } from "./core/mini-cart.js";
import { CartBadgeView, type MiniCartViewModel } from "./view/cart-badge-view.js";

export type { CartBadgeProps } from "./contracts.js";

export default function CartBadge({ initialCount = 0, href = "/checkout" }: CartBadgeProps) {
  const cart = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
  // null até a primeira leitura: no SSR só se sabe a contagem (initialCount)
  const [items, setItems] = useState<CartItem[] | null>(null);

  const refresh = useCallback(() => {
    cart.read().then(setItems, () => {});
  }, [cart]);

  useEffect(() => {
    refresh();
    return cart.subscribe(setItems);
  }, [cart, refresh]);

  const miniCart = useMemo<MiniCartViewModel | null>(() => {
    if (!items) return null;
    const { lines, hidden } = miniCartPreview(items);
    return {
      lines: lines.map((l) => ({ ...l, imageSrc: l.image ? mediaUrl(l.image) : "" })),
      hidden,
      totals: totalsOf(items),
    };
  }, [items]);

  return (
    <Root>
      <CartBadgeView count={items ? countItems(items) : initialCount} href={href} miniCart={miniCart} onOpen={refresh} />
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="cart-badge" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
