"use client";

// Composição publicada: histórico de compras (orders.history@1, do próprio time) + o product-card
// do TIME DE PRODUTO, renderizado por <Remote> na versão que o app escolher.
import type { ReactNode } from "react";
import { Remote, readData } from "@poc/remote-api";
import type { OrdersHistoryResult } from "@pedidos/order-tracker/contracts";
import type { BuyAgainProps } from "./contracts.js";
import { CONTRACT } from "./core/copy.js";
import { BuyAgainView } from "./view/buy-again-view.js";

export type { BuyAgainProps } from "./contracts.js";

export default function BuyAgain({ data }: BuyAgainProps) {
  const items = readData<OrdersHistoryResult>(data, CONTRACT)?.items ?? [];
  return (
    <Root>
      <BuyAgainView
        items={items}
        renderCard={(p) => <Remote name="product-card" props={{ id: p.id, name: p.name, price: p.price, image: p.image, compact: true }} />}
      />
    </Root>
  );
}

function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="buy-again" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
