// Regra de rastreio. Pura: o tempo entra como parâmetro.
import type { TrackingStatus } from "../contracts.js";

export const TRACKING_STEPS: readonly TrackingStatus[] = ["placed", "paid", "shipped", "out-for-delivery", "delivered"];

export type StepState = { readonly step: TrackingStatus; readonly state: "done" | "current" | "pending" };

/** Em que pé está cada etapa, dado o status atual do pedido. */
export function stepStates(status: TrackingStatus): StepState[] {
  const at = TRACKING_STEPS.indexOf(status);
  return TRACKING_STEPS.map((step, i) => ({ step, state: i < at || status === "delivered" ? "done" : i === at ? "current" : "pending" }));
}

/** Dias inteiros (calendário) entre agora e a previsão. */
export function daysUntil(eta: Date, now: Date = new Date()): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(eta) - day(now)) / 86_400_000);
}
