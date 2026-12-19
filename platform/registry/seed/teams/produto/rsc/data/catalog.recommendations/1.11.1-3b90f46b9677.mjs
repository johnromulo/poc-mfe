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

// platform/commerce/dist/api.js
var API_URL = true ? "http://localhost:4500" : "http://localhost:4500";
function apiUrl(path = "") {
  return `${API_URL}${path}`;
}

// teams/produto/components/product-shelf/dist/sdk/catalog-repository.js
var HttpCatalogRepository = class {
  baseUrl;
  token;
  constructor(baseUrl = apiUrl(), token = process.env.CATALOG_TOKEN ?? "segredo-do-time-de-catalogo") {
    this.baseUrl = baseUrl;
    this.token = token;
  }
  async get(query) {
    if (!this.token)
      throw new Error("sem credencial");
    const res = await fetch(`${this.baseUrl}/catalog/products${query}`, { headers: { authorization: `Bearer ${this.token}` } });
    if (!res.ok)
      throw new Error(`[cat\xE1logo] API respondeu ${res.status}`);
    return (await res.json()).items;
  }
  list(category) {
    return this.get(`?category=${encodeURIComponent(category)}`);
  }
  listAll() {
    return this.get("");
  }
};

// teams/produto/components/product-shelf/dist/loaders/recommendations.js
var catalog = new HttpCatalogRepository();
async function recommendations(rawParams) {
  const params = parseRecommendationsParams(rawParams);
  return { items: recommend(await catalog.listAll(), params), generatedAt: (/* @__PURE__ */ new Date()).toISOString() };
}
export {
  recommendations as default
};
