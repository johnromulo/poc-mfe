import { RemoteComponent } from "@poc/remote-next";
import { countItems, getCart } from "@poc/remote-next/cart";
import { RemoteFallback, SiteFooter, SiteHeader } from "@poc/vitrine-ui";

export const dynamic = "force-dynamic";

const alsoBuy = [
  { id: "tenis-court", name: "Tênis Court", price: 349.0, image: "tenis-court.jpg", compact: true },
  { id: "costela-de-adao", name: "Costela-de-adão", price: 189.0, image: "vaso-costela.jpg", compact: true },
];

// Zona de checkout: outro app Next (multi-zones), sem Cache Components, mesmos
// microcomponentes e o mesmo carrinho (cookie first-party).
export default async function Checkout() {
  const cart = await getCart();

  return (
    <>
      <SiteHeader
        zone="checkout"
        cart={
          <RemoteComponent
            name="cart-badge"
            props={{ initialCount: countItems(cart), href: "/checkout" }}
            fallback={
              <a className="host-nav__link" href="/checkout">
                Carrinho
              </a>
            }
          />
        }
      />

      <main className="host-main">
        <div className="host-wrap">
          <div className="host-section__head host-section__head--stack host-dim">
            <h1 className="host-h1">Seu carrinho</h1>
            <p className="host-lede">Os itens vieram da Home: o carrinho mora num cookie que as duas zonas leem no servidor.</p>
          </div>

          <div className="host-checkout">
            <RemoteComponent
              name="cart-summary"
              props={{ initialItems: cart }}
              fallback={<RemoteFallback>Não foi possível carregar o carrinho agora.</RemoteFallback>}
            />
            <aside className="host-checkout__aside" aria-labelledby="also-h">
              <h2 className="host-h3 host-dim" id="also-h">
                Leve também
              </h2>
              <div className="host-grid host-grid--2">
                {alsoBuy.map((p) => (
                  <RemoteComponent key={p.id} name="product-card" props={p} />
                ))}
              </div>
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
