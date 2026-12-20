// Texto de tela do card.
export const PRODUCT_CARD_COPY = {
  add: "Adicionar",
  added: "Adicionado",
  soldOut: "Esgotado",
  freeShipping: "Frete grátis",
  installments: (count: number, value: string) => `em até ${count}x de ${value} sem juros`,
  pix: (value: string) => `${value} no Pix`,
  pixOff: "10% off",
  quantityOf: (name: string) => `Quantidade de ${name}`,
  decrease: "Diminuir",
  increase: "Aumentar",
} as const;
