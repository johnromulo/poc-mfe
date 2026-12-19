// Texto de tela da vitrine.
import type { StockLevel } from "../contracts.js";

export const SHELF_COPY = {
  defaultTitle: "Vitrine",
  stock: { "sold-out": "esgotado", "last-units": "últimas unidades", "in-stock": "em estoque" } satisfies Record<StockLevel, string>,
  empty: (category: string) => `Nenhum produto em “${category}”.`,
  loading: "carregando catálogo do servidor do registry",
  renderedAt: (time: string) => `renderizado no registry às ${time}`,
} as const;
