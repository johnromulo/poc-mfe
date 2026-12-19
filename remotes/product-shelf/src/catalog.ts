// "API privada" do domínio de catálogo. Roda SÓ no servidor RSC do registry:
// o token e o número de estoque nunca chegam ao host nem ao browser.
const CATALOG_TOKEN = process.env.CATALOG_TOKEN ?? "segredo-do-time-de-catalogo";

export type CatalogItem = { id: string; name: string; price: number; image: string; stock: number };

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

export async function getCatalog(category: string) {
  if (!CATALOG_TOKEN) throw new Error("sem credencial");
  await new Promise((r) => setTimeout(r, 900)); // latência simulada de um serviço de verdade
  return DB[category] ?? [];
}
