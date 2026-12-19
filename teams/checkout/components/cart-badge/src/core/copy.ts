// Texto de tela do contador e do minicarrinho. A contagem em si é regra do carrinho (dono: cart-summary).
export const CART_BADGE_COPY = {
  label: "Carrinho",
  aria: (count: number) => `Carrinho, ${count === 1 ? "1 item" : `${count} itens`}. Abrir minicarrinho`,
  title: "Seu carrinho",
  items: (count: number) => (count === 1 ? "1 item" : `${count} itens`),
  empty: "Seu carrinho está vazio.",
  loading: "Abra o carrinho para ver os itens.",
  more: (n: number) => (n === 1 ? "+ 1 outro item" : `+ ${n} outros itens`),
  subtotal: "Subtotal",
  freeShipping: "Frete grátis garantido",
  missingForFreeShipping: (value: string) => `Faltam ${value} para o frete grátis`,
  cta: "Ver carrinho",
} as const;
