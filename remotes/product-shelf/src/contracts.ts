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
