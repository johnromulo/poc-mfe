// Regra de recomendação do catálogo (dono do dado). Pura: lista entra, lista sai.
import type { CatalogItem, RecommendationsParams, RecommendedProduct } from "../contracts.js";
import { stockLevel } from "./stock.js";

export const DEFAULT_RECOMMENDATIONS = 4;
export const MAX_RECOMMENDATIONS = 8;

/**
 * Recomenda o que tem estoque, sem repetir e sem o que quem consome já mostra; primeiro o que
 * está acabando (últimas unidades), depois por preço, do maior para o menor.
 */
export function recommend(items: readonly CatalogItem[], params: RecommendationsParams = {}): RecommendedProduct[] {
  const limit = Math.min(MAX_RECOMMENDATIONS, Math.max(1, Math.floor(params.limit ?? DEFAULT_RECOMMENDATIONS)));
  const exclude = new Set(params.exclude ?? []);
  const seen = new Set<string>();
  return items
    .filter((i) => i.stock > 0 && !exclude.has(i.id) && !seen.has(i.id) && Boolean(seen.add(i.id)))
    .map((i) => ({ id: i.id, name: i.name, price: i.price, image: i.image, stock: stockLevel(i.stock) }))
    .sort((a, b) => Number(b.stock === "last-units") - Number(a.stock === "last-units") || b.price - a.price)
    .slice(0, limit);
}

/** Valida os params que chegaram de outro time (entrada externa). Nunca lança. */
export function parseRecommendationsParams(raw: unknown): RecommendationsParams {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    ...(Number.isFinite(r.limit) ? { limit: Number(r.limit) } : {}),
    ...(Array.isArray(r.exclude) ? { exclude: r.exclude.filter((x): x is string => typeof x === "string").slice(0, 50) } : {}),
  };
}
