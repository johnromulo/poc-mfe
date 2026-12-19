"use client";

// Visual + mecânica do contador: a animação "bump" quando o número sobe é do componente;
// de onde vem o número (cookie, API) não é.
import { useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { cn } from "@poc/ui/lib/utils";
import { CART_BADGE_COPY as COPY } from "../core/copy.js";

export type CartBadgeViewProps = { count: number; href: string };

export function CartBadgeView({ count, href }: CartBadgeViewProps) {
  // anima só quando aumenta: a chave do Badge muda e a animação recomeça
  const [bump, setBump] = useState(0);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) setBump((b) => b + 1);
    last.current = count;
  }, [count]);

  return (
    <Button asChild variant="ghost" size="xl" className="gap-2.5 pr-2 pl-3 font-medium md:pl-3.5">
      <a href={href} aria-label={COPY.aria(count)}>
        {/* 1.4.0: ícone da sacola também no desktop */}
        <ShoppingBag className="size-[22px] md:size-5" aria-hidden="true" />
        <span className="max-md:sr-only">{COPY.label}</span>
        <Badge
          key={bump}
          variant={count ? "default" : "muted"}
          className={cn("h-7 min-w-7 rounded-full px-2 text-sm font-semibold tabular-nums", bump > 0 && "animate-bump")}
        >
          {count}
        </Badge>
      </a>
    </Button>
  );
}
