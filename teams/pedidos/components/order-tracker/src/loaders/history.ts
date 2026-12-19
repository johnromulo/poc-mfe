// Loader de orders.history@1 — executa no ambiente do time pedidos.
import type { OrdersHistoryResult } from "../contracts.js";
import { buyAgain, DEFAULT_BUY_AGAIN } from "../core/history.js";
import { PrivateOrdersRepository } from "../sdk/orders-repository.js";

const orders = new PrivateOrdersRepository();

export default async function history(raw: unknown): Promise<OrdersHistoryResult> {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const limit = Number.isFinite(p.limit) ? Number(p.limit) : DEFAULT_BUY_AGAIN;
  return { items: buyAgain(await orders.purchased(), limit) };
}
