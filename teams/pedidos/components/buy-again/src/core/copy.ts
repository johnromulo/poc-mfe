// Texto de tela. A regra do que aparece (mais recente primeiro, sem repetir) é do dono do dado:
// orders.history@1, no order-tracker.
export const BUY_AGAIN_COPY = {
  boughtAt: (date: string) => `comprado em ${date}`,
  empty: "Nada para comprar de novo por enquanto.",
} as const;

export const CONTRACT = "orders.history";
