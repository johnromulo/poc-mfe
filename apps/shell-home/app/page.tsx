import { Suspense } from "react";
import { RemoteComponent, registry } from "@poc/remote-next";
import { CachedRemoteComponent } from "@poc/remote-next/cached";
import { countItems, getCart } from "@poc/remote-next/cart";
import { CartPlaceholder, RemoteFallback, SiteFooter, SiteHeader } from "@poc/vitrine-ui";

// `image` é a chave da foto no CDN do registry, não uma URL do app.
const featured = [
  { id: "tenis-runner", name: "Tênis Runner", price: 399.9, image: "tenis-runner.jpg" },
  { id: "mochila-trilha", name: "Mochila Trilha", price: 249.0, image: "mochila-trilha.jpg" },
  { id: "relogio-smart", name: "Relógio Smart", price: 899.0, image: "relogio-smart.jpg" },
  { id: "fone-studio", name: "Fone Studio", price: 329.5, image: "headphone-dj.jpg" },
];

// Com Cache Components: o que é `CachedRemoteComponent` entra na casca estática (PPR);
// o que depende da request (cookie do carrinho, estoque ao vivo, manifesto) faz streaming.
export default function Home() {
  return (
    <>
      <SiteHeader
        zone="home"
        cart={
          <Suspense fallback={<CartPlaceholder />}>
            <CartBadge />
          </Suspense>
        }
      />

      <main className="host-main" id="inicio">
        <div className="host-wrap">
          <CachedRemoteComponent
            name="promo-banner"
            props={{
              eyebrow: "publicado pelo registry · sem rebuild",
              title: "Semana dos componentes",
              subtitle: "Esta vitrine foi publicada em runtime: nenhum app foi recompilado.",
            }}
          />
        </div>

        <section className="host-section" aria-labelledby="destaques-h">
          <div className="host-wrap">
            <div className="host-section__head host-dim">
              <h2 className="host-h2" id="destaques-h">
                Produtos em destaque
              </h2>
            </div>
            <div className="host-grid">
              {featured.map((p) => (
                <CachedRemoteComponent key={p.id} name="product-card" props={p} />
              ))}
            </div>
          </div>
        </section>

        <section className="host-lab" aria-labelledby="rsc-h">
          <div className="host-wrap">
            <div className="host-section__head host-section__head--stack host-dim">
              <h2 className="host-h2" id="rsc-h">
                Vitrine ao vivo
              </h2>
              <p className="host-lede">
                Renderizada inteira no servidor do registry e enviada como Flight. O estoque e o token da API de
                catálogo nunca passam pelo navegador. Os cards dentro dela são o mesmo product-card de cima.
              </p>
            </div>
            <div className="host-split">
              <Suspense fallback={null}>
                <RemoteComponent
                  name="product-shelf"
                  props={{ category: "treino", title: "Treino", columns: 2 }}
                  fallback={<RemoteFallback>Vitrine de treino indisponível agora.</RemoteFallback>}
                />
              </Suspense>
              <Suspense fallback={null}>
                <RemoteComponent
                  name="product-shelf"
                  props={{ category: "casa", title: "Casa", columns: 3 }}
                  fallback={<RemoteFallback>Vitrine de casa indisponível agora.</RemoteFallback>}
                />
              </Suspense>
            </div>
            <p className="host-note host-dim">
              Quer ver os três tipos lado a lado? Abra o <a href="/lab">Laboratório</a>.
            </p>
          </div>
        </section>

        <section className="host-section" aria-labelledby="rec-h">
          <div className="host-wrap">
            <div className="host-section__head host-dim">
              <h2 className="host-h2" id="rec-h">
                Recomendados para você
              </h2>
            </div>
            {/* "recomendados" não existe no manifesto: o slot cai no fallback do host */}
            <Suspense fallback={null}>
              <RemoteComponent
                name="recomendados"
                fallback={<RemoteFallback>Recomendações indisponíveis agora. O resto da página continua funcionando.</RemoteFallback>}
              />
            </Suspense>

            <details className="host-manifest host-dim">
              <summary>
                Manifesto em uso
                <span className="host-manifest__sig">verificado com Ed25519 · SRI sha384</span>
              </summary>
              <Suspense fallback={<pre>carregando…</pre>}>
                <ManifestDump />
              </Suspense>
            </details>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}

async function CartBadge() {
  const cart = await getCart(); // cookie → dinâmico
  return (
    <RemoteComponent
      name="cart-badge"
      props={{ initialCount: countItems(cart), href: "/checkout" }}
      fallback={
        <a className="host-nav__link" href="/checkout">
          Carrinho
        </a>
      }
    />
  );
}

async function ManifestDump() {
  const { connection } = await import("next/server");
  await connection();
  const manifest = await registry.getManifest().catch(() => null);
  return <pre>{manifest ? JSON.stringify(manifest, null, 2) : "registry indisponível"}</pre>;
}
