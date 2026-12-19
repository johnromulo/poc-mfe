import { RemoteSlot } from "@poc/remote-next";
import { Button } from "@poc/ui/components/button";
import { RemoteFallback, SectionHead, SiteFooter, SiteHeader, Wrap } from "@poc/ui/site";
import { countItems, getCart } from "./cart";

// Micro front-end do TIME DE PEDIDOS. A página junta componentes de três times, todos em runtime:
//   pedidos  → order-tracker (rastreio) e buy-again (compre de novo)
//   produto  → product-card (dentro do buy-again) e recommendations
//   checkout → cart-badge (minicart) no cabeçalho
// Enquanto o time pedidos não está cadastrado no hub, os componentes DELE caem no fallback
// (o hub não os conhece); os dos outros times funcionam. Cadastro: teams/pedidos/README.md.
export default async function MeusPedidos() {
  const cart = await getCart();
  return (
    <>
      <SiteHeader
        zone="pedidos"
        cart={
          <RemoteSlot
            name="cart-badge" place="pedidos.carrinho"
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
          <SectionHead as="h1" title="Meus pedidos">
            Micro front-end do time de pedidos. O rastreio e o &ldquo;compre de novo&rdquo; são componentes do próprio time; o
            card, as recomendações e o minicart vêm dos times de produto e checkout.
          </SectionHead>

          <RemoteSlot
            name="order-tracker" place="pedidos.rastreio"
            load="blocking"
            fallback={<RemoteFallback>Rastreio indisponível: o componente order-tracker não está no hub.</RemoteFallback>}
          />

          <section className="mt-14" aria-labelledby="again-h">
            <SectionHead id="again-h" title="Compre de novo" />
            <RemoteSlot
              name="buy-again" place="pedidos.compre-de-novo"
              props={{ limit: 3 }}
              fallback={<RemoteFallback>&ldquo;Compre de novo&rdquo; indisponível: o componente buy-again não está no hub.</RemoteFallback>}
            />
          </section>

          <section className="mt-14" aria-labelledby="rec-h">
            <SectionHead id="rec-h" title="Recomendados para você">
              Componente do time de produto.
            </SectionHead>
            <RemoteSlot
              name="recommendations" place="pedidos.recomendados"
              load="streaming"
              props={{ limit: 4 }}
              fallback={<RemoteFallback>Recomendações indisponíveis agora.</RemoteFallback>}
            />
          </section>
        </Wrap>
      </main>

      <SiteFooter versionsHref="/pedidos/config/components" />
    </>
  );
}
