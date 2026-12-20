// Visual das recomendações no app: grade de 2 colunas + rodapé de origem. Como na web, não sabe
// qual card desenhar (recebe renderCard).
import type { ReactNode } from "react";
import { Badge, Txt, View, space } from "@poc/ui-native";
import { RECOMMENDATIONS_COPY as COPY } from "../core/copy.js";
import type { RecommendationsViewItem } from "./recommendations-view.js";

export type { RecommendationsViewItem } from "./recommendations-view.js";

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
    <View accessibilityLabel={title ?? "Recomendações"} style={{ gap: space(4) }}>
      {title ? (
        <Txt variant="display" weight={600} size={20}>
          {title}
        </Txt>
      ) : null}
      {items.length === 0 ? (
        <Txt color="mutedForeground">{COPY.empty}</Txt>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space(3) }}>
          {items.map((item) => (
            <View key={item.id} style={{ width: "48.5%", gap: space(2.5) }}>
              {renderCard(item)}
              {item.lastUnits ? <Badge tone="warning">{COPY.lastUnits}</Badge> : null}
            </View>
          ))}
        </View>
      )}
      {generatedAt ? (
        <Txt variant="mono" size={11} color="faint">
          {COPY.source(generatedAt)}
        </Txt>
      ) : null}
    </View>
  );
}
