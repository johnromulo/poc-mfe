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

// teams/pedidos/components/order-tracker/dist/loaders/tracking.js
var orders = new HttpOrdersRepository();
async function tracking(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const orderId = typeof p.orderId === "string" && /^[A-Z0-9-]{3,20}$/.test(p.orderId) ? p.orderId : void 0;
  return { order: await orders.latest(orderId) };
}
export {
  tracking as default
};
