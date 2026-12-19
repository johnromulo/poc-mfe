// Visual das recomendações: grade + rodapé de origem. Não sabe de onde vêm os produtos nem
// qual card desenhar (recebe renderCard), então outro time pode usar com outro card.
import type { ReactNode } from "react";
import { Badge } from "@poc/ui/components/badge";
import { RECOMMENDATIONS_COPY as COPY } from "../core/copy.js";

export type RecommendationsViewItem = { id: string; lastUnits: boolean };

export function RecommendationsView<T extends RecommendationsViewItem>({
  title,
  items,
  generatedAt,
  renderCard,
}: {
  title?: string;
  items: readonly T[];
  generatedAt?: string;
  renderCard: (item: T) => ReactNode;
}) {
  return (
    <section aria-label={title ?? "Recomendações"} className="flex flex-col gap-4">
      {title ? <h3 className="m-0 font-display text-xl tracking-[-0.01em]">{title}</h3> : null}
      {items.length === 0 ? (
        <p className="m-0 text-muted-foreground">{COPY.empty}</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:gap-6 xl:grid-cols-4">
          {items.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-2.5">
              {renderCard(item)}
              {item.lastUnits ? <Badge variant="warning">{COPY.lastUnits}</Badge> : null}
            </li>
          ))}
        </ul>
      )}
      {generatedAt ? <p className="m-0 font-mono text-xs text-faint">{COPY.source(generatedAt)}</p> : null}
    </section>
  );
}
