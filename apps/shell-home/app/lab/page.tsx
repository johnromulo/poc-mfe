import { Suspense } from "react";
import { RemoteComponent } from "@poc/remote-next";
import { CachedRemoteComponent } from "@poc/remote-next/cached";
import { CartPlaceholder, RemoteFallback, SectionHead, SiteFooter, SiteHeader, Wrap } from "@poc/ui/site";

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
        <section className="host-band border-b bg-card pt-12 pb-14 md:pt-[72px] md:pb-20" aria-labelledby="lab-h">
          <Wrap>
            <SectionHead as="h1" id="lab-h" title="Os três tipos de microcomponente">
              O mesmo produto, entregue de três formas diferentes. Para quem compra, os três são iguais. Ligue o Raio-X
              (tecla X) para ver a diferença.
            </SectionHead>

            <div className="grid divide-y rounded-xl border lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              <div className="flex min-w-0 flex-col gap-5 px-4 py-5 md:p-7 [&>.rt-boundary]:max-lg:max-w-[420px]" data-lab="island">
                <div className="host-dim">
                  <h2 className="m-0 font-mono text-[15px] font-medium">island</h2>
                  <p className="mt-1.5 mb-0 text-sm text-muted-foreground lg:min-h-[4.5em]">
                    HTML renderizado pelo motor no servidor do host, com uma raiz React própria hidratada no cliente
                    quando fica visível.
                  </p>
                </div>
                <Suspense fallback={null}>
                  <RemoteComponent name="product-card" mode="island" props={product} />
                </Suspense>
              </div>
              <div className="flex min-w-0 flex-col gap-5 px-4 py-5 md:p-7 [&>.rt-boundary]:max-lg:max-w-[420px]" data-lab="client">
                <div className="host-dim">
                  <h2 className="m-0 font-mono text-[15px] font-medium">client</h2>
                  <p className="mt-1.5 mb-0 text-sm text-muted-foreground lg:min-h-[4.5em]">
                    Módulo ESM baixado em runtime (SRI conferido) que roda dentro da árvore React do host: mesmos
                    contexts, mesma hidratação.
                  </p>
                </div>
                <Suspense fallback={null}>
                  <RemoteComponent name="product-card" mode="client" props={product} />
                </Suspense>
              </div>
              <div className="flex min-w-0 flex-col gap-5 px-4 py-5 md:p-7 [&>.rt-boundary]:max-lg:max-w-[420px]" data-lab="rsc">
                <div className="host-dim">
                  <h2 className="m-0 font-mono text-[15px] font-medium">rsc</h2>
                  <p className="mt-1.5 mb-0 text-sm text-muted-foreground lg:min-h-[4.5em]">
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

            <SectionHead as="h2" title="Vitrine RSC + use cache" className="mt-14 mb-5">
              A mesma árvore RSC remota, agora cacheada no host com <code>use cache</code> (cacheLife “minutes”, tag{" "}
              <code>remote:product-shelf</code>). Recarregue: o horário desta fica igual, o da vitrine acima muda.
              Publicar uma versão nova no registry invalida a tag via webhook assinado.
            </SectionHead>
            <div className="max-w-[640px]">
              <CachedRemoteComponent name="product-shelf" props={{ category: "treino", title: "Treino (cacheado)", columns: 2 }} />
            </div>
          </Wrap>
        </section>
      </main>

      <SiteFooter versionsHref="/config/components" />
    </>
  );
}
