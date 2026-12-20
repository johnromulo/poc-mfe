// Visual do card no app: mesmas props e mesma mecânica da view web (quantidade, "Adicionado"
// piscando), desenhada com o design system nativo. Preço, parcelas e frete vêm de fora (core).
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Image, Txt, View, colors, radius, space } from "@poc/ui-native";
import { brl } from "@poc/commerce";
import { PRODUCT_CARD_COPY as COPY } from "../core/copy.js";
import type { ProductCardViewProps } from "./product-card-view.js";

export type { ProductCardViewProps } from "./product-card-view.js";

export function ProductCardView({ id, name, price, imageSrc, installments, freeShipping, soldOut, compact, maxQty, onAdd }: ProductCardViewProps) {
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
    <Card tone="primary" style={{ flex: 1 }}>
      <View testID={`product-${id}`} style={{ padding: space(2), paddingBottom: 0 }}>
        {imageSrc ? (
          <Image
            source={{ uri: imageSrc }}
            accessibilityLabel={name}
            style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.secondary, opacity: soldOut ? 0.45 : 1 }}
          />
        ) : (
          <View style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.secondary }} />
        )}
        {freeShipping ? (
          <Badge tone="inverse" style={{ position: "absolute", top: space(4), left: space(4) }}>
            {COPY.freeShipping}
          </Badge>
        ) : null}
      </View>

      <View style={{ padding: space(3), gap: space(1) }}>
        <Txt weight={500} size={compact ? 14 : 15} color="primaryForeground" alpha={0.7} numberOfLines={1}>
          {name}
        </Txt>
        <Txt variant="display" weight={700} size={compact ? 22 : 26} color="primaryForeground" tabular>
          {brl(price)}
        </Txt>
        <Txt size={12} color="primaryForeground" alpha={0.6} tabular style={{ marginTop: space(1), marginBottom: space(3) }}>
          {COPY.installments(installments.count, brl(installments.value))}
        </Txt>

        <View
          accessibilityLabel={COPY.quantityOf(name)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            borderWidth: 1,
            borderColor: "rgba(20, 20, 19, 0.25)",
            borderRadius: radius.full,
          }}
        >
          <Button variant="ghost" size="icon" color="primaryForeground" accessibilityLabel={COPY.decrease} disabled={soldOut || qty <= 1} onPress={() => setQty((q) => Math.max(1, q - 1))}>
            −
          </Button>
          <Txt weight={600} color="primaryForeground" tabular>
            {qty}
          </Txt>
          <Button variant="ghost" size="icon" color="primaryForeground" accessibilityLabel={COPY.increase} disabled={soldOut || qty >= maxQty} onPress={() => setQty((q) => Math.min(maxQty, q + 1))}>
            +
          </Button>
        </View>

        <Button
          size="lg"
          testID="add"
          disabled={soldOut}
          onPress={add}
          variant={soldOut ? "outline" : added ? "inverse" : "signal"}
          color={soldOut ? "primaryForeground" : undefined}
          style={{ marginTop: space(2) }}
        >
          {soldOut ? COPY.soldOut : added ? `✓ ${COPY.added}` : COPY.add}
        </Button>
      </View>
    </Card>
  );
}
