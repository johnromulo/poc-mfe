// teams/pedidos/components/order-tracker/dist/core/history.js
var DEFAULT_BUY_AGAIN = 3;
var MAX_BUY_AGAIN = 8;
function buyAgain(items, limit = DEFAULT_BUY_AGAIN) {
  const n = Math.min(MAX_BUY_AGAIN, Math.max(1, Math.floor(limit)));
  const seen = /* @__PURE__ */ new Set();
  return [...items].sort((a, b) => b.lastBoughtAt.localeCompare(a.lastBoughtAt)).filter((i) => !seen.has(i.id) && Boolean(seen.add(i.id))).slice(0, n);
}

// platform/commerce/dist/api.js
var API_URL = true ? "http://localhost:4500" : "http://localhost:4500";
function apiUrl(path = "") {
  return `${API_URL}${path}`;
}

// teams/pedidos/components/order-tracker/dist/sdk/orders-repository.js
var HttpOrdersRepository = class {
  baseUrl;
  token;
  constructor(baseUrl = apiUrl(), token = process.env.ORDERS_TOKEN ?? "segredo-do-time-de-pedidos") {
    this.baseUrl = baseUrl;
    this.token = token;
  }
  async get(path) {
    if (!this.token)
      throw new Error("sem credencial");
    const res = await fetch(`${this.baseUrl}${path}`, { headers: { authorization: `Bearer ${this.token}` } });
    if (!res.ok)
      throw new Error(`[pedidos] API respondeu ${res.status}`);
    return await res.json();
  }
  async latest(orderId) {
    const q = orderId ? `?orderId=${encodeURIComponent(orderId)}` : "";
    return (await this.get(`/orders/latest${q}`)).order;
  }
  async purchased() {
    return (await this.get("/orders/history")).items;
  }
};

// teams/pedidos/components/order-tracker/dist/loaders/history.js
var orders = new HttpOrdersRepository();
async function history(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const limit = Number.isFinite(p.limit) ? Number(p.limit) : DEFAULT_BUY_AGAIN;
  return { items: buyAgain(await orders.purchased(), limit) };
}
export {
  history as default
};
