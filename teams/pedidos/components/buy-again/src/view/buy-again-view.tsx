// Visual: grade de produtos já comprados. Quem compõe decide qual card desenhar (renderCard).
import type { ReactNode } from "react";
import { BUY_AGAIN_COPY as COPY } from "../core/copy.js";

export type BuyAgainViewItem = { id: string; lastBoughtAt: string };

const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export function BuyAgainView<T extends BuyAgainViewItem>({ items, renderCard }: { items: readonly T[]; renderCard: (item: T) => ReactNode }) {
  if (!items.length) return <p className="m-0 text-muted-foreground">{COPY.empty}</p>;
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3 md:gap-6">
      {items.map((item) => (
        <li key={item.id} className="flex min-w-0 flex-col gap-2">
          {renderCard(item)}
          <span className="font-mono text-xs text-faint">{COPY.boughtAt(date(item.lastBoughtAt))}</span>
        </li>
      ))}
    </ul>
  );
}
