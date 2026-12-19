// Visual do rastreio: cabeçalho do pedido, linha do tempo e previsão. Sem estado (roda no servidor).
import { Check, Truck } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@poc/ui/components/card";
import { cn } from "@poc/ui/lib/utils";
import { brl } from "@poc/commerce";
import type { TrackedOrder } from "../contracts.js";
import type { StepState } from "../core/tracking.js";
import { TRACKING_COPY as COPY } from "../core/copy.js";

const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export type OrderTrackerViewProps = {
  order: TrackedOrder | null;
  steps: StepState[];
  /** dias até a entrega (null = entregue) */
  daysLeft: number | null;
};

export function OrderTrackerView({ order, steps, daysLeft }: OrderTrackerViewProps) {
  if (!order) {
    return (
      <Card className="px-6 py-8 shadow-none">
        <p className="m-0 text-muted-foreground">{COPY.none}</p>
      </Card>
    );
  }
  const count = order.items.reduce((n, i) => n + i.qty, 0);
  return (
    <Card className="gap-6 py-6 shadow-none">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 px-6">
        <div>
          <CardTitle className="font-display text-2xl tracking-[-0.01em]">{COPY.title(order.id)}</CardTitle>
          <p className="m-0 mt-1 text-sm text-muted-foreground">
            {COPY.placedAt(date(order.placedAt))} · {COPY.items(count)} · {brl(order.total)}
          </p>
        </div>
        <Badge className="gap-1.5 border-transparent bg-signal font-mono text-[12px] font-medium text-signal-ink">
          <Truck className="size-3.5" aria-hidden="true" />
          {daysLeft === null ? COPY.delivered : COPY.eta(daysLeft)}
        </Badge>
      </CardHeader>
      <CardContent className="px-6">
        <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-5 md:gap-0">
          {steps.map((s, i) => (
            <li key={s.step} className="relative flex items-center gap-3 md:flex-col md:items-start md:gap-2.5">
              {i > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn("absolute top-3.5 right-full hidden h-0.5 w-full md:block", s.state === "pending" ? "bg-border" : "bg-signal")}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs",
                  s.state === "done" && "border-transparent bg-signal text-signal-ink",
                  s.state === "current" && "border-signal text-signal ring-4 ring-signal/20",
                  s.state === "pending" && "border-input text-faint",
                )}
              >
                {s.state === "done" ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className={cn("text-sm", s.state === "pending" ? "text-faint" : "text-foreground", s.state === "current" && "font-semibold")}>
                {COPY.steps[s.step]}
              </span>
            </li>
          ))}
        </ol>
        <p className="m-0 mt-5 border-t pt-4 font-mono text-xs text-muted-foreground">{COPY.carrier(order.carrier, order.trackingCode)}</p>
      </CardContent>
    </Card>
  );
}
