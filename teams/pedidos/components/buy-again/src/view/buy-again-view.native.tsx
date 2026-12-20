// Visual no app: grade de 2 colunas com o que o cliente já comprou. Quem compõe decide o card.
import type { ReactNode } from "react";
import { Txt, View, space } from "@poc/ui-native";
import { BUY_AGAIN_COPY as COPY } from "../core/copy.js";
import type { BuyAgainViewItem } from "./buy-again-view.js";

export type { BuyAgainViewItem } from "./buy-again-view.js";

const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export function BuyAgainView<T extends BuyAgainViewItem>({ items, renderCard }: { items: readonly T[]; renderCard: (item: T) => ReactNode }) {
  if (!items.length) return <Txt color="mutedForeground">{COPY.empty}</Txt>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space(3) }}>
      {items.map((item) => (
        <View key={item.id} style={{ width: "48.5%", gap: space(2) }}>
          {renderCard(item)}
          <Txt variant="mono" size={11} color="faint">
            {COPY.boughtAt(date(item.lastBoughtAt))}
          </Txt>
        </View>
      ))}
    </View>
  );
}
