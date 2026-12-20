// Visual do card no app: mesmas props e mesma mecânica da view web (quantidade, "Adicionado"
// piscando). Cada versão reproduz o layout que a MESMA versão tem na web (o registry injeta a versão
// do bundle em __MFE_VERSION__): 1.4 card escuro · 1.5 + parcelas · 1.6 + selo de frete · 2.0+ card claro.
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Icon, Image, Txt, View, colors, radius, since, space } from "@poc/ui-native";
import { brl } from "@poc/commerce";
import { PRODUCT_CARD_COPY as COPY } from "../core/copy.js";
import type { ProductCardViewProps } from "./product-card-view.js";

export type { ProductCardViewProps } from "./product-card-view.js";

declare const __MFE_VERSION__: string | undefined;
const VERSION = typeof __MFE_VERSION__ === "string" ? __MFE_VERSION__ : undefined;
/** 2.0+: card claro com preço grande (antes: card escuro sobre o "pedestal") */
const LIGHT = since(VERSION, "2.0.0");
const SHOW_INSTALLMENTS = since(VERSION, "1.5.0");
const SHOW_FREE_SHIPPING = since(VERSION, "1.6.0");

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

  const ink = LIGHT ? "primaryForeground" : "foreground";
  const image = imageSrc ? (
    <Image
      source={{ uri: imageSrc }}
      accessibilityLabel={name}
      style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.secondary, opacity: soldOut ? 0.45 : 1 }}
    />
  ) : (
    <View style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.secondary }} />
  );
  const badge =
    freeShipping && SHOW_FREE_SHIPPING ? (
      // 1.6: selo verde · 2.0+: selo escuro sobre a foto (como na web)
      <Badge tone={LIGHT ? "dark" : "signal"} style={{ position: "absolute", top: space(4), left: space(4) }}>
        {COPY.freeShipping}
      </Badge>
    ) : null;

  return (
    <Card tone={LIGHT ? "primary" : "card"} style={{ flex: 1 }}>
      <View
        testID={`product-${id}`}
        style={LIGHT ? { padding: space(2), paddingBottom: 0 } : { padding: space(2.5), paddingBottom: space(4), backgroundColor: colors.stage }}
      >
        {image}
        {badge}
      </View>

      <View style={{ padding: space(3), gap: space(1) }}>
        {LIGHT ? (
          <>
            <Txt weight={500} size={compact ? 14 : 15} color={ink} alpha={0.7} numberOfLines={1}>
              {name}
            </Txt>
            <Txt variant="display" weight={700} size={compact ? 22 : 26} color={ink} tabular>
              {brl(price)}
            </Txt>
          </>
        ) : (
          <>
            <Txt variant="display" weight={600} size={17} numberOfLines={1}>
              {name}
            </Txt>
            <Txt size={16} color="mutedForeground" tabular>
              {brl(price)}
            </Txt>
          </>
        )}
        {LIGHT && pixPrice !== undefined && !soldOut ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space(1.5), marginTop: space(1) }}>
            <Txt weight={600} size={14} color={ink} tabular>
              {COPY.pix(brl(pixPrice))}
            </Txt>
            <View style={{ backgroundColor: colors.signal, borderRadius: radius.full, paddingHorizontal: space(2), paddingVertical: 2 }}>
              <Txt variant="mono" weight={500} size={11} color="signalInk">
                {COPY.pixOff}
              </Txt>
            </View>
          </View>
        ) : null}
        {SHOW_INSTALLMENTS ? (
          <Txt size={LIGHT ? 12 : 13} color={LIGHT ? ink : "faint"} alpha={LIGHT ? 0.6 : undefined} tabular style={{ marginTop: LIGHT ? space(1) : 0 }}>
            {COPY.installments(installments.count, brl(installments.value))}
          </Txt>
        ) : null}

        <View style={{ marginTop: space(2.5), gap: space(2) }}>
          <View
            accessibilityLabel={COPY.quantityOf(name)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderWidth: 1,
              borderColor: LIGHT ? "rgba(20, 20, 19, 0.25)" : colors.input,
              borderRadius: radius.full,
            }}
          >
            <Button variant="ghost" size="icon" accessibilityLabel={COPY.decrease} disabled={soldOut || qty <= 1} onPress={() => setQty((q) => Math.max(1, q - 1))}>
              <Icon name="minus" color={ink} />
            </Button>
            <Txt weight={600} color={ink} tabular>
              {qty}
            </Txt>
            <Button variant="ghost" size="icon" accessibilityLabel={COPY.increase} disabled={soldOut || qty >= maxQty} onPress={() => setQty((q) => Math.min(maxQty, q + 1))}>
              <Icon name="plus" color={ink} />
            </Button>
          </View>

          <Button
            size="lg"
            testID="add"
            disabled={soldOut}
            onPress={add}
            // 2.0+: verde sinal / "Adicionado" escuro · 1.x: botão claro padrão
            variant={soldOut ? "outline" : added ? (LIGHT ? "inverse" : "secondary") : LIGHT ? "signal" : "default"}
            color={soldOut ? ink : undefined}
          >
            {soldOut ? (
              COPY.soldOut
            ) : added ? (
              <>
                <Icon name="check" color={LIGHT ? "primary" : "foreground"} />
                <Txt weight={600} size={16} color={LIGHT ? "primary" : "foreground"}>
                  {COPY.added}
                </Txt>
              </>
            ) : (
              COPY.add
            )}
          </Button>
        </View>
      </View>
    </Card>
  );
}
