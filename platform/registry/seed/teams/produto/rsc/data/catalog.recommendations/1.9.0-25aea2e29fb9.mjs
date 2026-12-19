// teams/produto/components/product-shelf/dist/core/stock.js
var LAST_UNITS_MAX = 3;
function stockLevel(stock) {
  if (stock <= 0)
    return "sold-out";
  if (stock <= LAST_UNITS_MAX)
    return "last-units";
  return "in-stock";
}

// teams/produto/components/product-shelf/dist/core/recommendations.js
var DEFAULT_RECOMMENDATIONS = 4;
var MAX_RECOMMENDATIONS = 8;
function recommend(items, params = {}) {
  const limit = Math.min(MAX_RECOMMENDATIONS, Math.max(1, Math.floor(params.limit ?? DEFAULT_RECOMMENDATIONS)));
  const exclude = new Set(params.exclude ?? []);
  const seen = /* @__PURE__ */ new Set();
  return items.filter((i) => i.stock > 0 && !exclude.has(i.id) && !seen.has(i.id) && Boolean(seen.add(i.id))).map((i) => ({ id: i.id, name: i.name, price: i.price, image: i.image, stock: stockLevel(i.stock) })).sort((a, b) => Number(b.stock === "last-units") - Number(a.stock === "last-units") || b.price - a.price).slice(0, limit);
}
function parseRecommendationsParams(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    ...Number.isFinite(r.limit) ? { limit: Number(r.limit) } : {},
    ...Array.isArray(r.exclude) ? { exclude: r.exclude.filter((x) => typeof x === "string").slice(0, 50) } : {}
  };
}

// teams/produto/components/product-shelf/dist/sdk/catalog-repository.js
var DB = {
  treino: [
    { id: "tenis-court", name: "T\xEAnis Court", price: 349, image: "tenis-court.jpg", stock: 12 },
    { id: "relogio-smart", name: "Rel\xF3gio Smart", price: 899, image: "relogio-smart.jpg", stock: 2 }
  ],
  casa: [
    { id: "costela-de-adao", name: "Costela-de-ad\xE3o", price: 189, image: "vaso-costela.jpg", stock: 8 },
    { id: "planta-suspensa", name: "Planta suspensa", price: 79.9, image: "planta-suspensa.jpg", stock: 0 },
    { id: "fone-compacto", name: "Fone Compacto", price: 149, image: "fone-studio.jpg", stock: 3 }
  ],
  // usado no Laboratório: o mesmo produto dos outros dois canais, agora via RSC
  lab: [{ id: "mochila-trilha", name: "Mochila Trilha", price: 249, image: "mochila-trilha.jpg", stock: 5 }]
};
var PrivateCatalogRepository = class {
  token;
  latencyMs;
  constructor(token = process.env.CATALOG_TOKEN ?? "segredo-do-time-de-catalogo", latencyMs = 900) {
    this.token = token;
    this.latencyMs = latencyMs;
  }
  async list(category) {
    if (!this.token)
      throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
    return DB[category] ?? [];
  }
  async listAll() {
    if (!this.token)
      throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
    return Object.values(DB).flat();
  }
};

// teams/produto/components/product-shelf/dist/loaders/recommendations.js
var catalog = new PrivateCatalogRepository(void 0, 250);
async function recommendations(rawParams) {
  const params = parseRecommendationsParams(rawParams);
  return { items: recommend(await catalog.listAll(), params), generatedAt: (/* @__PURE__ */ new Date()).toISOString() };
}
export {
  recommendations as default
};
