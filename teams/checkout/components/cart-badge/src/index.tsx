"use client";

// Composição publicada: view + contagem (regra do cart-summary) + porta do carrinho.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { countItems } from "@checkout/cart-summary/core";
import { createCookieCartStore } from "@checkout/cart-summary/sdk";
import type { CartBadgeProps } from "./contracts.js";
import { CartBadgeView } from "./view/cart-badge-view.js";

export type { CartBadgeProps } from "./contracts.js";

export default function CartBadge({ initialCount = 0, href = "/checkout" }: CartBadgeProps) {
  const cart = useMemo(() => createCookieCartStore(), []);
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    setCount(countItems(cart.read()));
    return cart.subscribe((items) => setCount(countItems(items)));
  }, [cart]);

  return (
    <Root>
      <CartBadgeView count={count} href={href} />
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
