// Composição do APP MOBILE: exatamente a mesma do index.tsx — regra de preço (core), carrinho
// (core + sdk do cart-summary, versão fixada) e a view. Muda só a view (.native) e o adaptador
// do carrinho (cart-store.native), que o build nativo escolhe sozinho.
import { useMemo } from "react";
import { apiUrl, mediaUrl } from "@poc/commerce";
import { addItem, MAX_QTY_PER_ITEM } from "@checkout/cart-summary/core";
import { createApiCartStore } from "@checkout/cart-summary/sdk";
import type { ProductCardProps } from "./contracts.js";
import { installmentsFor, showsFreeShipping } from "./core/pricing.js";
import { ProductCardView } from "./view/product-card-view.js";

export type { ProductCardProps } from "./contracts.js";

export default function ProductCard({ id, name, price, image, compact, soldOut }: ProductCardProps) {
  const cart = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
  return (
    <ProductCardView
      id={id}
      name={name}
      price={price}
      imageSrc={image ? mediaUrl(image) : ""}
      installments={installmentsFor(price)}
      freeShipping={showsFreeShipping(price, soldOut)}
      soldOut={soldOut}
      compact={compact}
      maxQty={MAX_QTY_PER_ITEM}
      onAdd={(qty) => void cart.read().then((cur) => cart.write(addItem(cur, { id, name, price, qty, ...(image ? { image } : {}) })))}
    />
  );
}
