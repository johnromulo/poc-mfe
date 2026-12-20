// Composição do APP MOBILE: mesma regra da web (contagem, totais e frete do dono do carrinho,
// linhas do minicarrinho) e mesma porta do carrinho (adaptador .native escolhido no build).
// "Ver carrinho" pede ao app a tela /checkout (navigate do motor nativo).
import { useCallback, useEffect, useMemo, useState } from "react";
import { navigate } from "@poc/remote-api";
import { countItems, totalsOf } from "@checkout/cart-summary/core";
import type { CartItem } from "@checkout/cart-summary/contracts";
import { createApiCartStore } from "@checkout/cart-summary/sdk";
import { apiUrl, mediaUrl } from "@poc/commerce";
import type { CartBadgeProps } from "./contracts.js";
import { miniCartPreview } from "./core/mini-cart.js";
import type { MiniCartViewModel } from "./view/cart-badge-view.js";
import { CartBadgeView } from "./view/cart-badge-view.native.js";

export type { CartBadgeProps } from "./contracts.js";

export default function CartBadge({ initialCount = 0, href = "/checkout" }: CartBadgeProps) {
  const cart = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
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
    <CartBadgeView
      count={items ? countItems(items) : initialCount}
      href={href}
      miniCart={miniCart}
      onOpen={refresh}
      onNavigate={navigate}
    />
  );
}
