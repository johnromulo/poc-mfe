// Composição publicada: dado do próprio time (orders.tracking@1, buscado pelo motor) + regra de
// rastreio + view. Island SEM hidratação: só HTML, zero JS no browser.
import type { ReactNode } from "react";
import { readData } from "@poc/remote-api";
import type { OrderTrackerProps, OrdersTrackingResult } from "./contracts.js";
import { daysUntil, stepStates } from "./core/tracking.js";
import { OrderTrackerView } from "./view/order-tracker-view.js";

export type { OrderTrackerProps } from "./contracts.js";

export default function OrderTracker({ data }: OrderTrackerProps) {
  const order = readData<OrdersTrackingResult>(data, "orders.tracking")?.order ?? null;
  return (
    <Root>
      <OrderTrackerView
        order={order}
        steps={order ? stepStates(order.status) : []}
        daysLeft={order && order.status !== "delivered" ? daysUntil(new Date(order.eta)) : null}
      />
    </Root>
  );
}

function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="order-tracker" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
