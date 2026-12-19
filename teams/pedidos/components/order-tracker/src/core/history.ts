// Regra de "compre de novo": o que foi comprado mais recentemente primeiro, sem repetir.
import type { PurchasedProduct } from "../contracts.js";

export const DEFAULT_BUY_AGAIN = 3;
export const MAX_BUY_AGAIN = 8;

export function buyAgain(items: readonly PurchasedProduct[], limit: number = DEFAULT_BUY_AGAIN): PurchasedProduct[] {
  const n = Math.min(MAX_BUY_AGAIN, Math.max(1, Math.floor(limit)));
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => b.lastBoughtAt.localeCompare(a.lastBoughtAt))
    .filter((i) => !seen.has(i.id) && Boolean(seen.add(i.id)))
    .slice(0, n);
}
