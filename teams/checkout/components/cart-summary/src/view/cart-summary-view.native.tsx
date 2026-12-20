// Visual do carrinho no app: lista com quantidade, totais e "Finalizar pedido". Mesmas props e
// mesmo texto (core/copy) da view web; não calcula nada (frete e totais vêm da regra).
import { Button, Card, Divider, Image, Txt, View, colors, radius, space } from "@poc/ui-native";
import { brl } from "@poc/commerce";
import { CART_COPY } from "../core/copy.js";
import type { CartSummaryViewProps } from "./cart-summary-view.js";

export type { CartSummaryViewItem, CartSummaryViewProps } from "./cart-summary-view.js";

export function CartSummaryView({
  items,
  totals,
  maxQty,
  freeShippingFrom,
  confirmed,
  emptyHref = "/",
  onQuantityChange,
  onCheckout,
  onNavigate,
}: CartSummaryViewProps & { onNavigate?: (href: string) => void }) {
  if (confirmed) {
    return (
      <Card style={{ padding: space(7), flexDirection: "row", gap: space(4) }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.signal, alignItems: "center", justifyContent: "center" }}>
          <Txt weight={600} color="signal">
            ✓
          </Txt>
        </View>
        <View style={{ flex: 1, gap: space(1.5) }}>
          <Txt variant="display" weight={600} size={24}>
            {CART_COPY.confirmedTitle}
          </Txt>
          <Txt color="mutedForeground">{CART_COPY.confirmedBody(CART_COPY.items(confirmed.count), brl(confirmed.total))}</Txt>
        </View>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card style={{ padding: space(7), gap: space(1.5) }}>
        <Txt variant="display" weight={600} size={24}>
          {CART_COPY.emptyTitle}
        </Txt>
        <Txt color="mutedForeground">{CART_COPY.emptyBody}</Txt>
        <Button size="lg" style={{ marginTop: space(4), alignSelf: "flex-start" }} onPress={() => onNavigate?.(emptyHref)}>
          {CART_COPY.emptyCta}
        </Button>
      </Card>
    );
  }

  return (
    <Card style={{ paddingHorizontal: space(4), paddingVertical: space(2) }}>
      {items.map((i) => (
        <View key={i.id} testID={`cart-line-${i.id}`} style={{ paddingVertical: space(4), gap: space(3), borderBottomWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
            {i.imageSrc ? (
              <Image source={{ uri: i.imageSrc }} style={{ width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.secondary }} />
            ) : (
              <View style={{ width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.secondary }} />
            )}
            <View style={{ flex: 1 }}>
              <Txt weight={600} numberOfLines={1}>
                {i.name}
              </Txt>
              <Txt size={14} color="mutedForeground">
                {CART_COPY.each(brl(i.price))}
              </Txt>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View accessibilityLabel={CART_COPY.quantityOf(i.name)} style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.input, borderRadius: radius.full }}>
              <Button variant="ghost" size="icon" accessibilityLabel={i.qty === 1 ? CART_COPY.remove(i.name) : CART_COPY.decrease(i.name)} onPress={() => onQuantityChange(i.id, i.qty - 1)}>
                {i.qty === 1 ? "✕" : "−"}
              </Button>
              <Txt weight={600} tabular style={{ minWidth: 22, textAlign: "center" }}>
                {i.qty}
              </Txt>
              <Button variant="ghost" size="icon" accessibilityLabel={CART_COPY.increase(i.name)} disabled={i.qty >= maxQty} onPress={() => onQuantityChange(i.id, i.qty + 1)}>
                +
              </Button>
            </View>
            <Txt weight={600} tabular>
              {brl(i.price * i.qty)}
            </Txt>
          </View>
        </View>
      ))}

      <View style={{ marginVertical: space(5), gap: space(2) }}>
        <Row label={CART_COPY.subtotal(totals.count)} value={brl(totals.subtotal)} />
        <Row label={CART_COPY.shipping} value={totals.shipping ? brl(totals.shipping) : CART_COPY.free} />
        <Divider style={{ marginTop: space(1) }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: space(2) }}>
          <Txt variant="display" weight={600} size={24}>
            {CART_COPY.total}
          </Txt>
          <Txt variant="display" weight={600} size={24} tabular testID="cart-total">
            {brl(totals.total)}
          </Txt>
        </View>
      </View>

      <View style={{ gap: space(3), paddingBottom: space(3) }}>
        <Button size="lg" onPress={onCheckout} testID="checkout">
          {CART_COPY.checkout}
        </Button>
        {totals.shipping ? (
          <Txt size={14} color="mutedForeground" style={{ textAlign: "center" }}>
            {CART_COPY.freeShippingFrom(brl(freeShippingFrom))}
          </Txt>
        ) : null}
      </View>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Txt color="mutedForeground">{label}</Txt>
      <Txt tabular>{value}</Txt>
    </View>
  );
}
