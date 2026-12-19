import { Suspense } from "react";
import { RemoteComponent } from "@poc/remote-next";
import { CachedRemoteComponent } from "@poc/remote-next/cached";
import { CartPlaceholder, RemoteFallback, SiteFooter, SiteHeader } from "@poc/vitrine-ui";

// O mesmo produto nos três canais: para quem compra, os três são iguais.
const product = { id: "mochila-trilha", name: "Mochila Trilha", price: 249.0, image: "mochila-trilha.jpg", compact: true };

export default function Lab() {
  return (
    <>
      <SiteHeader
        zone="lab"
        cart={
          // o mesmo cart-badge, aqui no modo client (dentro da árvore React do host)
          <Suspense fallback={<CartPlaceholder />}>
            <RemoteComponent name="cart-badge" mode="client" props={{ initialCount: 0, href: "/checkout" }} />
          </Suspense>
        }
      />

      <main className="host-main">
        <section className="host-lab host-lab--page" aria-labelledby="lab-h">
          <div className="host-wrap">
            <div className="host-section__head host-section__head--stack host-dim">
              <h1 className="host-h1" id="lab-h">
                Os três tipos de microcomponente
              </h1>
              <p className="host-lede">
                O mesmo produto, entregue de três formas diferentes. Para quem compra, os três são iguais. Ligue o
                Raio-X (tecla X) para ver a diferença.
              </p>
            </div>

            <div className="host-channels">
              <div className="host-channel" data-lab="island">
                <div className="host-dim">
                  <h2 className="host-channel__kind">island</h2>
                  <p className="host-channel__desc">
                    HTML renderizado pelo motor no servidor do host, com uma raiz React própria hidratada no cliente
                    quando fica visível.
                  </p>
                </div>
                <Suspense fallback={null}>
                  <RemoteComponent name="product-card" mode="island" props={product} />
                </Suspense>
              </div>
              <div className="host-channel" data-lab="client">
                <div className="host-dim">
                  <h2 className="host-channel__kind">client</h2>
                  <p className="host-channel__desc">
                    Módulo ESM baixado em runtime (SRI conferido) que roda dentro da árvore React do host: mesmos
                    contexts, mesma hidratação.
                  </p>
                </div>
                <Suspense fallback={null}>
                  <RemoteComponent name="product-card" mode="client" props={product} />
                </Suspense>
              </div>
              <div className="host-channel" data-lab="rsc">
                <div className="host-dim">
                  <h2 className="host-channel__kind">rsc</h2>
                  <p className="host-channel__desc">
                    Server Component executado no registry e enviado como Flight. Estoque e token da API ficam no
                    servidor; o card vira referência de cliente.
                  </p>
                </div>
                <Suspense fallback={null}>
                  <RemoteComponent
                    name="product-shelf"
                    props={{ category: "lab", title: "Via Flight", columns: 1 }}
                    fallback={<RemoteFallback>Servidor RSC indisponível agora.</RemoteFallback>}
                  />
                </Suspense>
              </div>
            </div>

            <div className="host-shelf-head host-dim">
              <h2 className="host-h3">Vitrine RSC + use cache</h2>
              <p className="host-lede">
                A mesma árvore RSC remota, agora cacheada no host com <code>use cache</code> (cacheLife “minutes”, tag{" "}
                <code>remote:product-shelf</code>). Recarregue: o horário desta fica igual, o da vitrine acima muda.
                Publicar uma versão nova no registry invalida a tag via webhook assinado.
              </p>
            </div>
            <CachedRemoteComponent name="product-shelf" props={{ category: "treino", title: "Treino (cacheado)", columns: 2 }} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
