"use client";

// Composição publicada no registry: view + regra de preço (core) + carrinho (porta do
// cart-summary, versão fixada no package.json). Uma versão para tudo isso junto.
import { useMemo, type ReactNode } from "react";
import { apiUrl, mediaUrl } from "@poc/commerce";
import { addItem, MAX_QTY_PER_ITEM } from "@checkout/cart-summary/core";
import { createApiCartStore } from "@checkout/cart-summary/sdk";
import type { ProductCardProps } from "./contracts.js";
import { installmentsFor, pixPriceFor, showsFreeShipping } from "./core/pricing.js";
import { ProductCardView } from "./view/product-card-view.js";

export type { ProductCardProps } from "./contracts.js";

export default function ProductCard({ id, name, price, image, compact, soldOut }: ProductCardProps) {
  const cart = useMemo(() => createApiCartStore({ baseUrl: apiUrl() }), []);
  return (
    <Root>
      <ProductCardView
        id={id}
        name={name}
        price={price}
        imageSrc={image ? mediaUrl(image) : ""}
        installments={installmentsFor(price)}
        pixPrice={pixPriceFor(price)}
        freeShipping={showsFreeShipping(price, soldOut)}
        soldOut={soldOut}
        compact={compact}
        maxQty={MAX_QTY_PER_ITEM}
        onAdd={(qty) => void cart.read().then((cur) => cart.write(addItem(cur, { id, name, price, qty, ...(image ? { image } : {}) })))}
      />
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="product-card" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
