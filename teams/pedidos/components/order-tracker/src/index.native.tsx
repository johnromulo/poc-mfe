// Composição do APP MOBILE: a mesma do index.tsx — dado do próprio time (orders.tracking@1, que o
// motor nativo busca no loader do time pedidos, via hub) + regra de rastreio (core) + view .native.
import { readData } from "@poc/remote-api";
import type { OrderTrackerProps, OrdersTrackingResult } from "./contracts.js";
import { daysUntil, stepStates } from "./core/tracking.js";
import { OrderTrackerView } from "./view/order-tracker-view.js";

export type { OrderTrackerProps } from "./contracts.js";

export default function OrderTracker({ data }: OrderTrackerProps) {
  const order = readData<OrdersTrackingResult>(data, "orders.tracking")?.order ?? null;
  return (
    <OrderTrackerView
      order={order}
      steps={order ? stepStates(order.status) : []}
      daysLeft={order && order.status !== "delivered" ? daysUntil(new Date(order.eta)) : null}
    />
  );
}
