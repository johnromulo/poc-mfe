// Loader de orders.tracking@1 — executa no ambiente do time pedidos.
import type { OrdersTrackingResult } from "../contracts.js";
import { PrivateOrdersRepository } from "../sdk/orders-repository.js";

const orders = new PrivateOrdersRepository();

export default async function tracking(raw: unknown): Promise<OrdersTrackingResult> {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const orderId = typeof p.orderId === "string" && /^[A-Z0-9-]{3,20}$/.test(p.orderId) ? p.orderId : undefined;
  return { order: await orders.latest(orderId) };
}
