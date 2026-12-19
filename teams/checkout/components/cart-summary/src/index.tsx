"use client";

// Composição publicada no registry: view pura + regra (core) + porta do carrinho (sdk), com o
// adaptador da API (1.5.0): o carrinho mora no backend do time de checkout, não no cookie.
// É a unidade versionada: a 1.3.0 do registry tem exatamente a view e a regra da 1.3.0 do pacote.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { apiUrl, mediaUrl } from "@poc/commerce";
import type { CartItem, CartSummaryProps } from "./contracts.js";
import { FREE_SHIPPING_FROM, MAX_QTY_PER_ITEM, sanitizeCart, setQuantity, totalsOf } from "./core/cart.js";
import { createApiCartStore } from "./sdk/cart-store.js";
import { CartSummaryView } from "./view/cart-summary-view.js";

export type { CartSummaryProps } from "./contracts.js";

export default function CartSummary({ initialItems = [] }: CartSummaryProps) {
  const store = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
  // SSR: os itens vêm do cookie lido pelo app; no cliente, o store assume e sincroniza
  const [items, setItems] = useState<CartItem[]>(() => sanitizeCart(initialItems));
  const [confirmed, setConfirmed] = useState<null | { count: number; total: number }>(null);

  useEffect(() => {
    // SSR trouxe os itens (o app leu da API no servidor); aqui o browser confirma na API
    store.read().then(setItems, (e) => console.warn("[cart-summary] API indisponível", e));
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
        onQuantityChange={(id, qty) => void store.read().then((cur) => store.write(setQuantity(cur, id, qty)))}
        onCheckout={() => {
          setConfirmed({ count: totals.count, total: totals.total });
          void store.write([]);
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
