// Regra de estoque da vitrine. O número cru é dado privado: vira um nível, e só o nível
// chega à página.
import type { StockLevel } from "../contracts.js";

/** Até este estoque, o produto aparece como "últimas unidades". */
export const LAST_UNITS_MAX = 3;

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "sold-out";
  if (stock <= LAST_UNITS_MAX) return "last-units";
  return "in-stock";
}
