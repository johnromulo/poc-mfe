"use client";

// Visual + mecânica do card: seletor de quantidade e o "Adicionado" piscando são do componente;
// o que acontece ao adicionar (carrinho), preço, parcelas e frete vêm de fora.
import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { Card } from "@poc/ui/components/card";
import { cn } from "@poc/ui/lib/utils";
import { brl } from "@poc/commerce";
import type { Installments } from "../contracts.js";
import { PRODUCT_CARD_COPY as COPY } from "../core/copy.js";

export type ProductCardViewProps = {
  id: string;
  name: string;
  price: number;
  imageSrc: string;
  installments: Installments;
  /** preço no Pix (2.5.0) */
  pixPrice?: number;
  freeShipping: boolean;
  soldOut?: boolean;
  compact?: boolean;
  maxQty: number;
  onAdd: (qty: number) => void;
};

export function ProductCardView({ id, name, price, imageSrc, installments, pixPrice, freeShipping, soldOut, compact, maxQty, onAdd }: ProductCardViewProps) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function add() {
    onAdd(qty);
    setAdded(true);
    setQty(1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1400);
  }

  return (
    <Card data-product={id} className="h-full gap-0 overflow-hidden border-transparent bg-primary py-0 text-primary-foreground shadow-none">
      <div className={cn("relative p-2 pb-0 md:p-2.5 md:pb-0")}>
        {freeShipping ? (
          <Badge className="absolute top-4 left-4 z-10 border-transparent bg-primary-foreground font-mono text-[11px] font-medium text-primary md:top-5 md:left-5">
            {COPY.freeShipping}
          </Badge>
        ) : null}
        {imageSrc ? (
          <img
            className={cn("aspect-[4/3] h-auto w-full rounded-[10px] bg-secondary object-cover", soldOut && "brightness-60 grayscale")}
            src={imageSrc}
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
        {pixPrice !== undefined && !soldOut ? (
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-1.5 text-[14px] font-semibold text-primary-foreground tabular-nums">
            {COPY.pix(brl(pixPrice))}
            <span className="rounded-full bg-signal px-2 py-0.5 font-mono text-[11px] font-medium text-signal-ink">{COPY.pixOff}</span>
          </p>
        ) : null}
        <p className="m-0 mt-1 mb-3 text-[13px] text-primary-foreground/60 tabular-nums md:mb-4">
          {COPY.installments(installments.count, brl(installments.value))}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label={COPY.quantityOf(name)}
            className={cn(
              "inline-flex items-center rounded-full border border-primary-foreground/25",
              compact ? "w-full justify-between" : "max-md:w-full max-md:justify-between",
            )}
          >
            <Button
              variant="ghost"
              size="icon-xl"
              className="hover:bg-primary-foreground/10 hover:text-primary-foreground"
              aria-label={COPY.decrease}
              disabled={soldOut || qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
            >
              <Minus />
            </Button>
            <span className="min-w-[22px] text-center font-semibold tabular-nums" aria-live="polite">
              {qty}
            </span>
            <Button
              variant="ghost"
              size="icon-xl"
              className="hover:bg-primary-foreground/10 hover:text-primary-foreground"
              aria-label={COPY.increase}
              disabled={soldOut || qty >= maxQty}
              onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            >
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
              COPY.soldOut
            ) : added ? (
              <>
                <Check />
                {COPY.added}
              </>
            ) : (
              COPY.add
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
}
