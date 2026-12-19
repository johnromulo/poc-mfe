// Visual da vitrine, sem estado e sem dados: roda no servidor. Recebe os cards prontos (quem
// compõe decide qual card usar) e o nível de estoque de cada um.
import type { CSSProperties, ReactNode } from "react";
import { Badge } from "@poc/ui/components/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@poc/ui/components/card";
import { Skeleton } from "@poc/ui/components/skeleton";
import type { StockLevel } from "../contracts.js";
import { SHELF_COPY as COPY } from "../core/copy.js";

const grid = "grid list-none gap-3 p-0 m-0 grid-cols-2 md:gap-4 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]";

export function ProductShelfFrame({ title, footer, children }: { title: string; footer: string; children: ReactNode }) {
  return (
    <Card aria-label={title} className="gap-4 bg-background py-4 shadow-none md:py-6">
      <CardHeader className="px-4 md:px-6">
        <CardTitle className="font-display text-xl tracking-[-0.01em]">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-4 md:px-6">{children}</CardContent>
      <CardFooter className="border-t px-4 pt-3.5 font-mono text-xs text-muted-foreground md:px-6 [.border-t]:pt-3.5">{footer}</CardFooter>
    </Card>
  );
}

export function ProductShelfGhosts({ n }: { n: number }) {
  return (
    <div className={grid} style={{ "--cols": n } as CSSProperties} aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-[330px] rounded-xl border bg-shimmer animate-shimmer" />
      ))}
      <span className="sr-only">{COPY.loading}</span>
    </div>
  );
}

export type ProductShelfGridItem = { id: string; card: ReactNode; stock: StockLevel };

export function ProductShelfGrid({ items, columns, category }: { items: ProductShelfGridItem[]; columns?: number; category: string }) {
  if (items.length === 0) return <p className="m-0 text-muted-foreground">{COPY.empty(category)}</p>;
  return (
    <ul className={grid} style={{ "--cols": columns ?? items.length } as CSSProperties}>
      {items.map((p) => (
        <li key={p.id} className="flex min-w-0 flex-col gap-2.5">
          {p.card}
          <StockBadge level={p.stock} />
        </li>
      ))}
    </ul>
  );
}

export function StockBadge({ level }: { level: StockLevel }) {
  if (level === "sold-out")
    return (
      <Badge variant="muted" className="text-faint">
        {COPY.stock[level]}
      </Badge>
    );
  return <Badge variant={level === "last-units" ? "warning" : "secondary"}>{COPY.stock[level]}</Badge>;
}
