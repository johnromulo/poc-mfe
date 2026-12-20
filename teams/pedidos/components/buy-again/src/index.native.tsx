// Composição do APP MOBILE: histórico de compras (orders.history@1, do próprio time) + o product-card
// do TIME DE PRODUTO por <Remote>, como na web. O card não entra neste bundle.
import { Remote, readData } from "@poc/remote-api";
import type { OrdersHistoryResult } from "@pedidos/order-tracker/contracts";
import type { BuyAgainProps } from "./contracts.js";
import { CONTRACT } from "./core/copy.js";
import { BuyAgainView } from "./view/buy-again-view.js";

export type { BuyAgainProps } from "./contracts.js";

export default function BuyAgain({ data }: BuyAgainProps) {
  const items = readData<OrdersHistoryResult>(data, CONTRACT)?.items ?? [];
  return (
    <BuyAgainView
      items={items}
      renderCard={(p) => <Remote name="product-card" placeholderHeight={380} props={{ id: p.id, name: p.name, price: p.price, image: p.image, compact: true }} />}
    />
  );
}
