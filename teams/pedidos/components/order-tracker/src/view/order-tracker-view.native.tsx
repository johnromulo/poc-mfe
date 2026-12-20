// Visual do rastreio no app: cabeçalho do pedido, linha do tempo vertical e previsão. Mesmas props
// e mesmo texto (core/copy) da view web; as etapas vêm da regra (core/tracking).
import { Badge, Card, Divider, Txt, View, colors, radius, space } from "@poc/ui-native";
import { brl } from "@poc/commerce";
import { TRACKING_COPY as COPY } from "../core/copy.js";
import type { OrderTrackerViewProps } from "./order-tracker-view.js";

export type { OrderTrackerViewProps } from "./order-tracker-view.js";

const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export function OrderTrackerView({ order, steps, daysLeft }: OrderTrackerViewProps) {
  if (!order) {
    return (
      <Card style={{ padding: space(6) }}>
        <Txt color="mutedForeground">{COPY.none}</Txt>
      </Card>
    );
  }
  const count = order.items.reduce((n, i) => n + i.qty, 0);
  return (
    <Card style={{ padding: space(5), gap: space(4) }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: space(3) }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="display" weight={700} size={22}>
            {COPY.title(order.id)}
          </Txt>
          <Txt size={13} color="mutedForeground">
            {`${COPY.placedAt(date(order.placedAt))} · ${COPY.items(count)} · ${brl(order.total)}`}
          </Txt>
        </View>
        <Badge tone={daysLeft === null ? "neutral" : "signal"}>{daysLeft === null ? COPY.delivered : COPY.eta(daysLeft)}</Badge>
      </View>

      <Divider />

      <View style={{ gap: 0 }}>
        {steps.map((s, i) => {
          const done = s.state === "done";
          const current = s.state === "current";
          return (
            <View key={s.step} style={{ flexDirection: "row", gap: space(3), minHeight: 44 }}>
              <View style={{ alignItems: "center", width: 22 }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: done ? colors.primary : current ? colors.signal : "transparent",
                    borderWidth: done || current ? 0 : 1.5,
                    borderColor: colors.input,
                  }}
                >
                  {done ? (
                    <Txt size={12} weight={700} color="primaryForeground">
                      ✓
                    </Txt>
                  ) : null}
                </View>
                {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: done ? colors.primary : colors.border }} /> : null}
              </View>
              <Txt weight={current ? 600 : 400} color={s.state === "pending" ? "faint" : "foreground"} style={{ paddingTop: 1 }}>
                {COPY.steps[s.step]}
              </Txt>
            </View>
          );
        })}
      </View>

      <View style={{ backgroundColor: colors.secondary, borderRadius: radius.md, padding: space(3) }}>
        <Txt variant="mono" size={12} color="mutedForeground">
          {COPY.carrier(order.carrier, order.trackingCode)}
        </Txt>
      </View>
    </Card>
  );
}
