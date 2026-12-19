// teams/pedidos/components/order-tracker/dist/core/history.js
var DEFAULT_BUY_AGAIN = 3;
var MAX_BUY_AGAIN = 8;
function buyAgain(items, limit = DEFAULT_BUY_AGAIN) {
  const n = Math.min(MAX_BUY_AGAIN, Math.max(1, Math.floor(limit)));
  const seen = /* @__PURE__ */ new Set();
  return [...items].sort((a, b) => b.lastBoughtAt.localeCompare(a.lastBoughtAt)).filter((i) => !seen.has(i.id) && Boolean(seen.add(i.id))).slice(0, n);
}

// teams/pedidos/components/order-tracker/dist/sdk/orders-repository.js
var day = 864e5;
var PrivateOrdersRepository = class {
  token;
  latencyMs;
  now;
  constructor(token = process.env.ORDERS_TOKEN ?? "segredo-do-time-de-pedidos", latencyMs = 200, now = () => /* @__PURE__ */ new Date()) {
    this.token = token;
    this.latencyMs = latencyMs;
    this.now = now;
  }
  async wait() {
    if (!this.token)
      throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
  }
  async latest(orderId = "VV-10423") {
    await this.wait();
    const now = this.now().getTime();
    return {
      id: orderId,
      placedAt: new Date(now - 2 * day).toISOString(),
      total: 729.4,
      items: [
        { name: "T\xEAnis Runner", qty: 1 },
        { name: "Fone Studio", qty: 1 }
      ],
      status: "shipped",
      carrier: "Transportadora Sinal",
      trackingCode: "SN4821-77BR",
      eta: new Date(now + 2 * day).toISOString()
    };
  }
  async purchased() {
    await this.wait();
    const now = this.now().getTime();
    return [
      { id: "planta-suspensa", name: "Planta suspensa", price: 79.9, image: "planta-suspensa.jpg", lastBoughtAt: new Date(now - 40 * day).toISOString() },
      { id: "tenis-runner", name: "T\xEAnis Runner", price: 399.9, image: "tenis-runner.jpg", lastBoughtAt: new Date(now - 2 * day).toISOString() },
      { id: "fone-studio", name: "Fone Studio", price: 329.5, image: "headphone-dj.jpg", lastBoughtAt: new Date(now - 2 * day).toISOString() },
      { id: "mochila-trilha", name: "Mochila Trilha", price: 249, image: "mochila-trilha.jpg", lastBoughtAt: new Date(now - 90 * day).toISOString() }
    ];
  }
};

// teams/pedidos/components/order-tracker/dist/loaders/history.js
var orders = new PrivateOrdersRepository();
async function history(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const limit = Number.isFinite(p.limit) ? Number(p.limit) : DEFAULT_BUY_AGAIN;
  return { items: buyAgain(await orders.purchased(), limit) };
}
export {
  history as default
};
