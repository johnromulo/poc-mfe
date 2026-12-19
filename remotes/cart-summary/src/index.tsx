"use client";

// Composição publicada no registry: view pura + regra (core) + porta do carrinho (sdk).
// É a unidade versionada: a 1.3.0 do registry tem exatamente a view e a regra da 1.3.0 do pacote.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { mediaUrl } from "@poc/commerce";
import type { CartItem, CartSummaryProps } from "./contracts.js";
import { FREE_SHIPPING_FROM, MAX_QTY_PER_ITEM, sanitizeCart, setQuantity, totalsOf } from "./core/cart.js";
import { createCookieCartStore } from "./sdk/cart-store.js";
import { CartSummaryView } from "./view/cart-summary-view.js";

export type { CartSummaryProps } from "./contracts.js";

export default function CartSummary({ initialItems = [] }: CartSummaryProps) {
  const store = useMemo(() => createCookieCartStore(), []);
  // SSR: os itens vêm do cookie lido pelo app; no cliente, o store assume e sincroniza
  const [items, setItems] = useState<CartItem[]>(() => sanitizeCart(initialItems));
  const [confirmed, setConfirmed] = useState<null | { count: number; total: number }>(null);

  useEffect(() => {
    setItems(store.read());
    return store.subscribe(setItems);
  }, [store]);

  const totals = totalsOf(items);
  return (
    <Root>
      <CartSummaryView
        items={items.map((i) => ({ ...i, imageSrc: i.image ? mediaUrl(i.image) : "" }))}
        totals={totals}
        maxQty={MAX_QTY_PER_ITEM}
        freeShippingFrom={FREE_SHIPPING_FROM}
        confirmed={confirmed}
        onQuantityChange={(id, qty) => store.write(setQuantity(store.read(), id, qty))}
        onCheckout={() => {
          setConfirmed({ count: totals.count, total: totals.total });
          store.write([]);
        }}
      />
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="cart-summary" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
