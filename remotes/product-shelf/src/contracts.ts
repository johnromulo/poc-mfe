// Contratos da vitrine. Só tipos.

export type ProductShelfProps = { readonly category: string; readonly title?: string; readonly columns?: number };

/** Item do catálogo como a API privada devolve. `stock` nunca sai do servidor do registry. */
export type CatalogItem = {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly image: string;
  readonly stock: number;
};

export type StockLevel = "sold-out" | "last-units" | "in-stock";

// ---------- contrato de dados oferecido: catalog.recommendations@1 ----------
// O time de catálogo é dono do dado e da regra; outros times só consomem por este contrato.
// Mudança incompatível = catalog.recommendations@2 (as duas podem conviver).

export type RecommendationsParams = {
  /** quantos produtos (1–8, padrão 4) */
  readonly limit?: number;
  /** ids que quem consome já está mostrando */
  readonly exclude?: readonly string[];
};

/** Produto recomendado: o estoque sai como nível, nunca o número cru. */
export type RecommendedProduct = {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly image: string;
  readonly stock: StockLevel;
};

export type RecommendationsResult = {
  readonly items: readonly RecommendedProduct[];
  /** quando o catálogo gerou a lista (ISO) */
  readonly generatedAt: string;
};
