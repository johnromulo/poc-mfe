// Porta da API de pedidos e o adaptador HTTP. Roda SÓ no ambiente do time pedidos: dados do
// cliente e o token da API ficam aqui; sai só o contrato. Na POC, a API é a mock.
import { apiUrl } from "@poc/commerce";
import type { PurchasedProduct, TrackedOrder } from "../contracts.js";

export interface OrdersRepository {
  latest(orderId?: string): Promise<TrackedOrder | null>;
  purchased(): Promise<PurchasedProduct[]>;
}

export class HttpOrdersRepository implements OrdersRepository {
  constructor(
    private readonly baseUrl: string = apiUrl(),
    private readonly token: string = process.env.ORDERS_TOKEN ?? "segredo-do-time-de-pedidos",
  ) {}

  private async get<T>(path: string): Promise<T> {
    if (!this.token) throw new Error("sem credencial");
    const res = await fetch(`${this.baseUrl}${path}`, { headers: { authorization: `Bearer ${this.token}` } });
    if (!res.ok) throw new Error(`[pedidos] API respondeu ${res.status}`);
    return (await res.json()) as T;
  }

  async latest(orderId?: string): Promise<TrackedOrder | null> {
    const q = orderId ? `?orderId=${encodeURIComponent(orderId)}` : "";
    return (await this.get<{ order: TrackedOrder | null }>(`/orders/latest${q}`)).order;
  }

  async purchased(): Promise<PurchasedProduct[]> {
    return (await this.get<{ items: PurchasedProduct[] }>("/orders/history")).items;
  }
}
