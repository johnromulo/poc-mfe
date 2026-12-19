"use client";

import { useEffect, useRef, useState } from "react";
import { countItems, readCart, EVT_CHANGE, type CartItem } from "@poc/commerce";

// initialCount vem do SSR (a zona lê o cookie) → sem "pulo" de 0 para N na hidratação.
type Props = { initialCount?: number; href?: string };

export default function CartBadge({ initialCount = 0, href = "/checkout" }: Props) {
  const [count, setCount] = useState(initialCount);
  const [bump, setBump] = useState(0);
  const last = useRef(initialCount);

  useEffect(() => {
    const apply = (n: number) => {
      if (n > last.current) setBump((b) => b + 1); // anima só quando aumenta
      last.current = n;
      setCount(n);
    };
    apply(countItems(readCart()));
    const onChange = (e: Event) => apply(countItems((e as CustomEvent<CartItem[]>).detail));
    window.addEventListener(EVT_CHANGE, onChange);
    return () => window.removeEventListener(EVT_CHANGE, onChange);
  }, []);

  const label = count === 1 ? "1 item" : `${count} itens`;
  return (
    <a className="vv-cart-badge" href={href} aria-label={`Carrinho, ${label}`}>
      <svg className="vv-cart-badge__icon" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <path d="M4 7h14l-1.2 11H5.2L4 7zM8 7V5.5a3 3 0 0 1 6 0V7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <span className="vv-cart-badge__word">Carrinho</span>
      <span
        key={bump}
        className={`vv-cart-badge__count${count ? "" : " vv-cart-badge__count--empty"}${bump ? " is-bump" : ""}`}
      >
        {count}
      </span>
    </a>
  );
}
