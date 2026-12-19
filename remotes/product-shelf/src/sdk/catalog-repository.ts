// Porta do catálogo e o adaptador da "API privada". Roda SÓ no servidor RSC do registry:
// o token e o número de estoque nunca chegam ao app nem ao browser.
import type { CatalogItem } from "../contracts.js";

export interface CatalogRepository {
  list(category: string): Promise<CatalogItem[]>;
  /** catálogo inteiro (todas as categorias) */
  listAll(): Promise<CatalogItem[]>;
}

const DB: Record<string, CatalogItem[]> = {
  treino: [
    { id: "tenis-court", name: "Tênis Court", price: 349.0, image: "tenis-court.jpg", stock: 12 },
    { id: "relogio-smart", name: "Relógio Smart", price: 899.0, image: "relogio-smart.jpg", stock: 2 },
  ],
  casa: [
    { id: "costela-de-adao", name: "Costela-de-adão", price: 189.0, image: "vaso-costela.jpg", stock: 8 },
    { id: "planta-suspensa", name: "Planta suspensa", price: 79.9, image: "planta-suspensa.jpg", stock: 0 },
    { id: "fone-compacto", name: "Fone Compacto", price: 149.0, image: "fone-studio.jpg", stock: 3 },
  ],
  // usado no Laboratório: o mesmo produto dos outros dois canais, agora via RSC
  lab: [{ id: "mochila-trilha", name: "Mochila Trilha", price: 249.0, image: "mochila-trilha.jpg", stock: 5 }],
};

/** Adaptador da POC: dados fixos com a latência de um serviço de verdade. */
export class PrivateCatalogRepository implements CatalogRepository {
  constructor(
    private readonly token: string = process.env.CATALOG_TOKEN ?? "segredo-do-time-de-catalogo",
    private readonly latencyMs = 900,
  ) {}

  async list(category: string): Promise<CatalogItem[]> {
    if (!this.token) throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
    return DB[category] ?? [];
  }

  async listAll(): Promise<CatalogItem[]> {
    if (!this.token) throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
    return Object.values(DB).flat();
  }
}
