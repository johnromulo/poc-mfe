// Texto de tela do contador. A contagem em si é regra do carrinho (dono: cart-summary).
export const CART_BADGE_COPY = {
  label: "Carrinho",
  aria: (count: number) => `Carrinho, ${count === 1 ? "1 item" : `${count} itens`}`,
} as const;
