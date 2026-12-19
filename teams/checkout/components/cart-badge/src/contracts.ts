// Contratos do contador do carrinho. Só tipos.

/** `initialCount` vem do SSR (o app lê o cookie) → sem "pulo" de 0 para N na hidratação. */
export type CartBadgeProps = { readonly initialCount?: number; readonly href?: string };
