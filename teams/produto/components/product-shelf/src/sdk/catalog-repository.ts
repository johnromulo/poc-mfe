// Porta do catálogo e o adaptador HTTP. Roda SÓ no servidor (ambiente do time de produto): o
// token e o número de estoque nunca chegam ao app nem ao browser. Os dados vêm da API do
// catálogo (na POC, a API mock: platform/mock-api).
import { apiUrl } from "@poc/commerce";
import type { CatalogItem } from "../contracts.js";

export interface CatalogRepository {
  list(category: string): Promise<CatalogItem[]>;
  /** catálogo inteiro (todas as categorias) */
  listAll(): Promise<CatalogItem[]>;
}

export class HttpCatalogRepository implements CatalogRepository {
  constructor(
    private readonly baseUrl: string = apiUrl(),
    private readonly token: string = process.env.CATALOG_TOKEN ?? "segredo-do-time-de-catalogo",
  ) {}

  private async get(query: string): Promise<CatalogItem[]> {
    if (!this.token) throw new Error("sem credencial");
    const res = await fetch(`${this.baseUrl}/catalog/products${query}`, { headers: { authorization: `Bearer ${this.token}` } });
    if (!res.ok) throw new Error(`[catálogo] API respondeu ${res.status}`);
    return ((await res.json()) as { items: CatalogItem[] }).items;
  }

  list(category: string) {
    return this.get(`?category=${encodeURIComponent(category)}`);
  }

  listAll() {
    return this.get("");
  }
}
