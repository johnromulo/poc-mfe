// Porta da API de pedidos e o adaptador da POC. Roda SÓ no ambiente do time pedidos: dados do
// cliente e o token da API ficam aqui; sai só o contrato.
import type { PurchasedProduct, TrackedOrder } from "../contracts.js";

export interface OrdersRepository {
  latest(orderId?: string): Promise<TrackedOrder | null>;
  purchased(): Promise<PurchasedProduct[]>;
}

const day = 86_400_000;

/** Adaptador da POC: um cliente de demonstração, com datas relativas a "agora". */
export class PrivateOrdersRepository implements OrdersRepository {
  constructor(
    private readonly token: string = process.env.ORDERS_TOKEN ?? "segredo-do-time-de-pedidos",
    private readonly latencyMs = 200,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async wait() {
    if (!this.token) throw new Error("sem credencial");
    await new Promise((r) => setTimeout(r, this.latencyMs));
  }

  async latest(orderId = "VV-10423"): Promise<TrackedOrder | null> {
    await this.wait();
    const now = this.now().getTime();
    return {
      id: orderId,
      placedAt: new Date(now - 2 * day).toISOString(),
      total: 729.4,
      items: [
        { name: "Tênis Runner", qty: 1 },
        { name: "Fone Studio", qty: 1 },
      ],
      status: "shipped",
      carrier: "Transportadora Sinal",
      trackingCode: "SN4821-77BR",
      eta: new Date(now + 2 * day).toISOString(),
    };
  }

  async purchased(): Promise<PurchasedProduct[]> {
    await this.wait();
    const now = this.now().getTime();
    return [
      { id: "planta-suspensa", name: "Planta suspensa", price: 79.9, image: "planta-suspensa.jpg", lastBoughtAt: new Date(now - 40 * day).toISOString() },
      { id: "tenis-runner", name: "Tênis Runner", price: 399.9, image: "tenis-runner.jpg", lastBoughtAt: new Date(now - 2 * day).toISOString() },
      { id: "fone-studio", name: "Fone Studio", price: 329.5, image: "headphone-dj.jpg", lastBoughtAt: new Date(now - 2 * day).toISOString() },
      { id: "mochila-trilha", name: "Mochila Trilha", price: 249, image: "mochila-trilha.jpg", lastBoughtAt: new Date(now - 90 * day).toISOString() },
    ];
  }
}
