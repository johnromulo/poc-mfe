// Contratos do card de produto. Só tipos.

/** Props do componente publicado. `image` é a chave da foto no CDN do registry. */
export type ProductCardProps = {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly image?: string;
  readonly compact?: boolean;
  readonly soldOut?: boolean;
};

export type Installments = { readonly count: number; readonly value: number };
