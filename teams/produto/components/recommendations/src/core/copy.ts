// Texto de tela. A recomendação em si é regra do time de catálogo (contrato catalog.recommendations@1).
export const RECOMMENDATIONS_COPY = {
  empty: "Sem recomendações agora.",
  source: (time: string) => `dados do time de catálogo (catalog.recommendations@1) · gerados às ${time}`,
  lastUnits: "últimas unidades",
} as const;

export const CONTRACT = "catalog.recommendations";
