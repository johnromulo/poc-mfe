// Contratos do componente de recomendações. Só tipos.
import type { RemoteData } from "@poc/remote-api";

export type RecommendationsProps = {
  /** título opcional (a página pode já ter o dela) */
  readonly title?: string;
  /** quantos produtos pedir ao catálogo (vai como param do contrato) */
  readonly limit?: number;
  /** preenchido pelo motor com os contratos declarados em mfe.requires */
  readonly data?: RemoteData;
};
