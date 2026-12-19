import { RemoteSlot } from "@poc/remote-next";
import { countItems, getCart } from "./cart";
import { Button } from "@poc/ui/components/button";
import { RemoteFallback, SectionHead, SiteFooter, SiteHeader, Wrap } from "@poc/ui/site";

export const dynamic = "force-dynamic";

const alsoBuy = [
  { id: "tenis-court", name: "Tênis Court", price: 349.0, image: "tenis-court.jpg", compact: true },
  { id: "costela-de-adao", name: "Costela-de-adão", price: 189.0, image: "vaso-costela.jpg", compact: true },
];

// Zona de checkout: outro app Next (multi-zones), sem Cache Components, mesmos
// microcomponentes e o mesmo carrinho. Modo por uso: cada <RemoteSlot> pode declarar `load` aqui;
// sem isso, vale o padrão do app (/checkout/config/components): bloqueante ou streaming.
export default async function Checkout() {
  const cart = await getCart();

  return (
    <>
      <SiteHeader
        zone="checkout"
        cart={
          <RemoteSlot
            name="cart-badge" place="checkout.carrinho"
            props={{ initialCount: countItems(cart), href: "/checkout" }}
            fallback={
              <Button asChild variant="ghost" size="xl">
                <a href="/checkout">Carrinho</a>
              </Button>
            }
          />
        }
      />

      <main className="host-main pt-8">
        <Wrap>
          <SectionHead as="h1" title="Seu carrinho">
            O carrinho mora na API do time de checkout: este app lê no servidor (SSR) e os componentes atualizam pelo browser.
          </SectionHead>

          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <RemoteSlot
              name="cart-summary" place="checkout.resumo"
              load="blocking"
              props={{ initialItems: cart }}
              fallback={<RemoteFallback>Não foi possível carregar o carrinho agora.</RemoteFallback>}
            />
            <aside aria-labelledby="also-h">
              <SectionHead as="h3" id="also-h" title="Leve também" className="mb-4" />
              <div className="host-grid grid grid-cols-2 gap-3 md:gap-6">
                {alsoBuy.map((p) => (
                  <RemoteSlot key={p.id} name="product-card" place="checkout.sugestoes" props={p} />
                ))}
              </div>
            </aside>
          </div>

          {/* componente do TIME DE PRODUTO (regra de recomendação dele, dados do catálogo dele) */}
          <section className="mt-16" aria-labelledby="rec-h">
            <SectionHead id="rec-h" title="Recomendados para você">
              Componente publicado pelo time de produto, com a regra e os dados do catálogo dele.
            </SectionHead>
            {/* abaixo da dobra: não segura o primeiro byte da página */}
            <RemoteSlot
              name="recommendations" place="checkout.recomendados"
              load="streaming"
              props={{ limit: 4 }}
              fallback={<RemoteFallback>Recomendações indisponíveis agora.</RemoteFallback>}
            />
          </section>
        </Wrap>
      </main>

      <SiteFooter versionsHref="/checkout/config/components" />
    </>
  );
}
