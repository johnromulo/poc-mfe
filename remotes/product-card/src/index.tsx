"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { Card } from "@poc/ui/components/card";
import { cn } from "@poc/ui/lib/utils";
import { addToCart, brl, mediaUrl } from "@poc/commerce";

// `image` é a chave da foto no CDN do registry (ex.: "tenis-runner.jpg").
type Props = { id: string; name: string; price: number; image?: string; compact?: boolean; soldOut?: boolean };

// 1.6.0: mesma regra de frete grátis do cart-summary
const FREE_SHIPPING_FROM = 299;

export default function ProductCard({ id, name, price, image, compact, soldOut }: Props) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function add() {
    addToCart({ id, name, price, qty, image });
    setAdded(true);
    setQty(1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1400);
  }

  const src = image ? mediaUrl(image) : "";
  return (
    <Root>
      {/* 2.0.0: redesign — cartão claro (invertido), preço em destaque e CTA verde */}
      <Card data-product={id} className="h-full gap-0 overflow-hidden border-transparent bg-primary py-0 text-primary-foreground shadow-none">
        {/* palco: foto sobre um pedestal de luz */}
        <div
          className={cn(
            "relative p-2 pb-0 md:p-2.5 md:pb-0",
          )}
        >
          {!soldOut && price >= FREE_SHIPPING_FROM ? (
            <Badge className="absolute top-4 left-4 z-10 border-transparent bg-primary-foreground font-mono text-[11px] font-medium text-primary md:top-5 md:left-5">
              Frete grátis
            </Badge>
          ) : null}
          {src ? (
            <img
              className={cn(
                "aspect-[4/3] h-auto w-full rounded-[10px] bg-secondary object-cover",
                soldOut && "brightness-60 grayscale",
              )}
              src={src}
              alt={name}
              width={400}
              height={300}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="aspect-[4/3] w-full rounded-[10px] bg-secondary" aria-hidden="true" />
          )}
        </div>

        <div className={cn("flex flex-1 flex-col gap-1 p-3 md:px-[18px] md:pt-4 md:pb-[18px]", compact && "md:p-3.5")}>
          <h3 className={cn("m-0 text-[15px] font-medium text-primary-foreground/70 md:text-base", compact && "md:text-sm")}>{name}</h3>
          <p className="m-0 font-display text-[26px] leading-none font-bold tracking-[-0.03em] tabular-nums md:text-[32px]">{brl(price)}</p>
          {/* 1.5.0: parcelamento */}
          <p className="m-0 mt-1 mb-3 text-[13px] text-primary-foreground/60 tabular-nums md:mb-4">em até 10x de {brl(price / 10)} sem juros</p>

          <div className="mt-auto flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label={`Quantidade de ${name}`}
              className={cn("inline-flex items-center rounded-full border border-primary-foreground/25", compact ? "w-full justify-between" : "max-md:w-full max-md:justify-between")}
            >
              <Button variant="ghost" size="icon-xl" className="hover:bg-primary-foreground/10 hover:text-primary-foreground" aria-label="Diminuir" disabled={soldOut || qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}>
                <Minus />
              </Button>
              <span className="min-w-[22px] text-center font-semibold tabular-nums" aria-live="polite">
                {qty}
              </span>
              <Button variant="ghost" size="icon-xl" className="hover:bg-primary-foreground/10 hover:text-primary-foreground" aria-label="Aumentar" disabled={soldOut || qty >= 9} onClick={() => setQty((q) => Math.min(9, q + 1))}>
                <Plus />
              </Button>
            </div>
            <Button
              size="xl"
              data-action="add"
              onClick={add}
              disabled={soldOut}
              variant={soldOut ? "outline" : added ? "secondary" : "default"}
              className={cn(
                "min-w-[120px] flex-1 disabled:opacity-100",
                !soldOut && !added && "bg-signal text-signal-ink hover:bg-signal/85",
                added && "bg-primary-foreground text-primary hover:bg-primary-foreground",
                soldOut && "border-primary-foreground/25 bg-transparent text-primary-foreground/50",
                compact && "w-full flex-none",
                "max-md:w-full max-md:flex-none",
              )}
            >
              {soldOut ? (
                "Esgotado"
              ) : added ? (
                <>
                  <Check />
                  Adicionado
                </>
              ) : (
                "Adicionar"
              )}
            </Button>
          </div>
        </div>
      </Card>
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="product-card" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
