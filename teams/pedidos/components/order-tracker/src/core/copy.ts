// Texto de tela do rastreio.
import type { TrackingStatus } from "../contracts.js";

export const TRACKING_COPY = {
  title: (id: string) => `Pedido ${id}`,
  placedAt: (date: string) => `feito em ${date}`,
  steps: {
    placed: "Pedido feito",
    paid: "Pagamento aprovado",
    shipped: "Enviado",
    "out-for-delivery": "Saiu para entrega",
    delivered: "Entregue",
  } satisfies Record<TrackingStatus, string>,
  eta: (days: number) => (days <= 0 ? "chega hoje" : days === 1 ? "chega amanhã" : `chega em ${days} dias`),
  delivered: "entregue",
  carrier: (carrier: string, code: string) => `${carrier} · ${code}`,
  items: (n: number) => (n === 1 ? "1 item" : `${n} itens`),
  none: "Você ainda não tem pedidos em andamento.",
} as const;
