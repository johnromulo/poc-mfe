// Contratos do domínio pedidos (time pedidos). Só tipos.
import type { RemoteData } from "@poc/remote-api";

export type TrackingStatus = "placed" | "paid" | "shipped" | "out-for-delivery" | "delivered";

export type TrackedOrder = {
  readonly id: string;
  /** ISO */
  readonly placedAt: string;
  readonly total: number;
  readonly items: readonly { readonly name: string; readonly qty: number }[];
  readonly status: TrackingStatus;
  readonly carrier: string;
  readonly trackingCode: string;
  /** previsão de entrega (ISO) */
  readonly eta: string;
};

/** Props do componente publicado; `data` vem do motor (contrato orders.tracking@1). */
export type OrderTrackerProps = { readonly orderId?: string; readonly data?: RemoteData };

// ---------- contratos de dados oferecidos (o time pedidos é o dono) ----------

/** orders.tracking@1 */
export type OrdersTrackingParams = { readonly orderId?: string };
export type OrdersTrackingResult = { readonly order: TrackedOrder | null };

/** orders.history@1: produtos que o cliente já comprou (para "compre de novo") */
export type OrdersHistoryParams = { readonly limit?: number };
export type PurchasedProduct = {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly image: string;
  /** ISO */
  readonly lastBoughtAt: string;
};
export type OrdersHistoryResult = { readonly items: readonly PurchasedProduct[] };
