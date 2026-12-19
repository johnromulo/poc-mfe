"use client";

// Visual + mecânica do contador e do minicarrinho flutuante: animação "bump" quando o número sobe,
// abrir/fechar (popover nativo: funciona antes da hidratação e sem JS) e o desenho das linhas.
// De onde vêm os itens (cookie, API) e as contas (totais, frete) não é daqui.
import { useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { PopoverContent, PopoverTrigger, usePopover } from "@poc/ui/components/popover";
import { cn } from "@poc/ui/lib/utils";
import { brl } from "@poc/commerce";
import type { CartItem, CartTotals } from "@checkout/cart-summary/contracts";
import { CART_BADGE_COPY as COPY } from "../core/copy.js";

export type MiniCartViewLine = CartItem & { readonly imageSrc: string };

export type MiniCartViewModel = {
  readonly lines: readonly MiniCartViewLine[];
  /** unidades que não couberam no flutuante */
  readonly hidden: number;
  readonly totals: CartTotals;
};

export type CartBadgeViewProps = {
  count: number;
  /** tela do carrinho */
  href: string;
  /** null: o carrinho ainda não foi lido (SSR, antes da hidratação, sem JS) */
  miniCart: MiniCartViewModel | null;
  /** o flutuante abriu (a composição aproveita para reler o carrinho) */
  onOpen?: () => void;
};

export function CartBadgeView({ count, href, miniCart, onOpen }: CartBadgeViewProps) {
  // anima só quando aumenta: a chave do Badge muda e a animação recomeça
  const [bump, setBump] = useState(0);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) setBump((b) => b + 1);
    last.current = count;
  }, [count]);
  const popover = usePopover();

  return (
    <>
      <Button asChild variant="ghost" size="xl" className="gap-2.5 pr-2 pl-3 font-medium md:pl-3.5">
        <PopoverTrigger handle={popover} aria-label={COPY.aria(count)}>
          <ShoppingBag className="size-[22px] md:size-5" aria-hidden="true" />
          <span className="max-md:sr-only">{COPY.label}</span>
          <Badge
            key={bump}
            variant={count ? "default" : "muted"}
            className={cn("h-7 min-w-7 rounded-full px-2 text-sm font-semibold tabular-nums", bump > 0 && "animate-bump")}
          >
            {count}
          </Badge>
        </PopoverTrigger>
      </Button>

      <PopoverContent
        handle={popover}
        align="end"
        aria-label={COPY.title}
        className="w-[min(22rem,calc(100vw-2rem))] p-0"
        onToggle={(e: React.ToggleEvent<HTMLDivElement>) => {
          if (e.newState === "open") onOpen?.();
        }}
      >
        <MiniCartView count={count} href={href} miniCart={miniCart} />
      </PopoverContent>
    </>
  );
}

function MiniCartView({ count, href, miniCart }: Omit<CartBadgeViewProps, "onOpen">) {
  return (
    <div className="grid gap-4 p-5">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-display text-lg font-bold tracking-[-0.01em]">{COPY.title}</h2>
        <span className="text-sm text-muted-foreground tabular-nums">{COPY.items(miniCart?.totals.count ?? count)}</span>
      </header>

      {miniCart === null ? (
        <p className="m-0 text-sm text-muted-foreground">{COPY.loading}</p>
      ) : miniCart.lines.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{COPY.empty}</p>
      ) : (
        <>
          <ul className="m-0 grid list-none gap-3 p-0">
            {miniCart.lines.map((l) => (
              <li key={l.id} className="grid grid-cols-[48px_1fr_auto] items-center gap-3">
                <span className="bg-pedestal size-12 overflow-hidden rounded-md">
                  {l.imageSrc ? <img src={l.imageSrc} alt="" className="size-full object-contain p-1" loading="lazy" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{l.name}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {l.qty} × {brl(l.price)}
                  </span>
                </span>
                <span className="text-sm font-medium tabular-nums">{brl(l.price * l.qty)}</span>
              </li>
            ))}
          </ul>
          {miniCart.hidden > 0 ? <p className="m-0 text-xs text-muted-foreground">{COPY.more(miniCart.hidden)}</p> : null}

          <div className="grid gap-1 border-t pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">{COPY.subtotal}</span>
              <span className="font-display text-lg font-bold tabular-nums">{brl(miniCart.totals.subtotal)}</span>
            </div>
            <p className={cn("m-0 text-xs", miniCart.totals.missingForFreeShipping > 0 ? "text-muted-foreground" : "text-signal")}>
              {miniCart.totals.missingForFreeShipping > 0
                ? COPY.missingForFreeShipping(brl(miniCart.totals.missingForFreeShipping))
                : COPY.freeShipping}
            </p>
          </div>
        </>
      )}

      <Button asChild size="xl" className="w-full">
        <a href={href}>{COPY.cta}</a>
      </Button>
    </div>
  );
}
