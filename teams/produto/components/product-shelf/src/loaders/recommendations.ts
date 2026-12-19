// Loader do contrato catalog.recommendations@1. Roda NO SERVIDOR DO REGISTRY (lado do time de
// catálogo): o token da API e o estoque cru ficam aqui; sai só o contrato.
import type { RecommendationsResult } from "../contracts.js";
import { parseRecommendationsParams, recommend } from "../core/recommendations.js";
import { PrivateCatalogRepository } from "../sdk/catalog-repository.js";

const catalog = new PrivateCatalogRepository(undefined, 250);

export default async function recommendations(rawParams: unknown): Promise<RecommendationsResult> {
  const params = parseRecommendationsParams(rawParams);
  return { items: recommend(await catalog.listAll(), params), generatedAt: new Date().toISOString() };
}
