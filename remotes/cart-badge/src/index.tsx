"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { cn } from "@poc/ui/lib/utils";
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
    <Root>
      <Button asChild variant="ghost" size="xl" className="gap-2.5 pr-2 pl-3 font-medium md:pl-3.5">
        <a href={href} aria-label={`Carrinho, ${label}`}>
          {/* 1.4.0: ícone da sacola também no desktop */}
          <ShoppingBag className="size-[22px] md:size-5" aria-hidden="true" />
          <span className="max-md:sr-only">Carrinho</span>
          <Badge
            key={bump}
            variant={count ? "default" : "muted"}
            className={cn("h-7 min-w-7 rounded-full px-2 text-sm font-semibold tabular-nums", bump > 0 && "animate-bump")}
          >
            {count}
          </Badge>
        </a>
      </Button>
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
