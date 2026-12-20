// Composição do APP MOBILE: a mesma do index.tsx — regra (core), porta do carrinho (sdk, com o
// adaptador .native) e view (.native). "Ver produtos" (carrinho vazio) pede ao app a tela inicial.
import { useEffect, useMemo, useState } from "react";
import { navigate } from "@poc/remote-api";
import { apiUrl, mediaUrl } from "@poc/commerce";
import type { CartItem, CartSummaryProps } from "./contracts.js";
import { FREE_SHIPPING_FROM, MAX_QTY_PER_ITEM, sanitizeCart, setQuantity, totalsOf } from "./core/cart.js";
import { createApiCartStore } from "./sdk/cart-store.js";
import { CartSummaryView } from "./view/cart-summary-view.native.js";

export type { CartSummaryProps } from "./contracts.js";

export default function CartSummary({ initialItems = [] }: CartSummaryProps) {
  const store = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
  const [items, setItems] = useState<CartItem[]>(() => sanitizeCart(initialItems));
  const [confirmed, setConfirmed] = useState<null | { count: number; total: number }>(null);

  useEffect(() => {
    store.read().then(setItems, (e) => console.warn("[cart-summary] API indisponível", e));
    return store.subscribe((next) => {
      setItems(next);
      if (next.length) setConfirmed(null);
    });
  }, [store]);

  const totals = totalsOf(items);
  return (
    <CartSummaryView
      items={items.map((i) => ({ ...i, imageSrc: i.image ? mediaUrl(i.image) : "" }))}
      totals={totals}
      maxQty={MAX_QTY_PER_ITEM}
      freeShippingFrom={FREE_SHIPPING_FROM}
      confirmed={confirmed}
      onQuantityChange={(id, qty) => void store.read().then((cur) => store.write(setQuantity(cur, id, qty)))}
      onCheckout={() => {
        setConfirmed({ count: totals.count, total: totals.total });
        void store.write([]);
      }}
      onNavigate={navigate}
    />
  );
}
