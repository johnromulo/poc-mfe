import { Suspense } from "react";
import { registry } from "@poc/remote-next";
import { RemoteSlot } from "@poc/remote-next/cached";
import { countItems, getCart } from "./cart";
import { ChevronDown } from "lucide-react";
import { Badge } from "@poc/ui/components/badge";
import { Button } from "@poc/ui/components/button";
import { CartPlaceholder, RemoteFallback, SectionHead, SiteFooter, SiteHeader, Wrap } from "@poc/ui/site";

// `image` é a chave da foto no CDN do registry, não uma URL do app.
const featured = [
  { id: "tenis-runner", name: "Tênis Runner", price: 399.9, image: "tenis-runner.jpg" },
  { id: "mochila-trilha", name: "Mochila Trilha", price: 249.0, image: "mochila-trilha.jpg" },
  { id: "relogio-smart", name: "Relógio Smart", price: 899.0, image: "relogio-smart.jpg" },
  { id: "fone-studio", name: "Fone Studio", price: 329.5, image: "headphone-dj.jpg" },
];

// Modo de carregamento por uso: cada <RemoteSlot> pode declarar `load` (e `revalidate`) aqui no
// código; sem isso, vale o padrão do app (tela /config/components).
//   cache sob demanda → entra na casca da página já renderizado (ISR; funciona sem JS);
//   streaming → chega depois da casca, a cada requisição.
// `perRequest`: depende do usuário (cookie) e nunca vai para cache compartilhado.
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

      <main className="host-main pt-8" id="inicio">
        <Wrap>
          {/* campanha muda pouco: cache revalidado a cada hora (e na hora, quando sai versão nova) */}
          <RemoteSlot
            name="promo-banner" place="home.banner"
            load="cache"
            revalidate="hours"
            props={{
              eyebrow: "publicado pelo registry · sem rebuild",
              title: "Semana dos componentes",
              subtitle: "Esta vitrine foi publicada em runtime: nenhum app foi recompilado.",
            }}
          />
        </Wrap>

        <section className="pt-11 md:pt-[72px]" aria-labelledby="destaques-h">
          <Wrap>
            <SectionHead id="destaques-h" title="Produtos em destaque" />
            <div className="host-grid grid grid-cols-2 gap-3 md:gap-6 xl:grid-cols-4">
              {featured.map((p) => (
                <RemoteSlot key={p.id} name="product-card" place="home.destaques" props={p} />
              ))}
            </div>
          </Wrap>
        </section>

        <section className="host-band mt-16 border-y bg-card py-12 md:mt-24 md:pt-[72px] md:pb-20" aria-labelledby="rsc-h">
          <Wrap>
            <SectionHead id="rsc-h" title="Vitrine ao vivo">
              Renderizada inteira no servidor do registry e enviada como Flight. O estoque e o token da API de catálogo
              nunca passam pelo navegador. Os cards dentro dela são o mesmo product-card de cima.
            </SectionHead>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              {/* o mesmo componente em dois modos: treino ao vivo (estoque a cada request), casa no padrão */}
              <RemoteSlot
                name="product-shelf" place="home.vitrine-treino"
                load="streaming"
                props={{ category: "treino", title: "Treino", columns: 2 }}
                fallback={<RemoteFallback>Vitrine de treino indisponível agora.</RemoteFallback>}
              />
              <RemoteSlot
                name="product-shelf" place="home.vitrine-casa"
                props={{ category: "casa", title: "Casa", columns: 3 }}
                fallback={<RemoteFallback>Vitrine de casa indisponível agora.</RemoteFallback>}
              />
            </div>
            <p className="host-dim mt-3.5 text-sm text-faint">
              Quer ver os três tipos lado a lado? Abra o{" "}
              <a className="underline underline-offset-4" href="/lab">
                Laboratório
              </a>
              .
            </p>
          </Wrap>
        </section>

        <section className="pt-11 md:pt-[72px]" aria-labelledby="rec-h">
          <Wrap>
            <SectionHead id="rec-h" title="Recomendados para você" />
            {/* componente do time Vitrine: dados do time de catálogo + product-card por <Remote> */}
            <RemoteSlot
              name="recommendations" place="home.recomendados"
              load="streaming"
              props={{ limit: 4 }}
              fallback={<RemoteFallback>Recomendações indisponíveis agora. O resto da página continua funcionando.</RemoteFallback>}
            />

            <details className="host-dim group mt-[72px] rounded-xl border bg-card">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 font-semibold [&::-webkit-details-marker]:hidden">
                Manifesto em uso
                <span className="flex items-center gap-4">
                  <Badge variant="muted" className="hidden font-mono font-normal sm:inline-flex">
                    verificado com Ed25519 · SRI sha384
                  </Badge>
                  <ChevronDown className="size-4 text-faint transition-transform group-open:rotate-180" aria-hidden="true" />
                </span>
              </summary>
              <Suspense fallback={<pre className="m-0 border-t p-5 font-mono text-xs">carregando…</pre>}>
                <ManifestDump />
              </Suspense>
            </details>
          </Wrap>
        </section>
      </main>

      <SiteFooter versionsHref="/config/components" />
    </>
  );
}

async function CartBadge() {
  const cart = await getCart(); // cookie → dinâmico
  return (
    <RemoteSlot
      name="cart-badge" place="home.carrinho"
      perRequest
      props={{ initialCount: countItems(cart), href: "/checkout" }}
      fallback={
        <Button asChild variant="ghost" size="xl">
          <a href="/checkout">Carrinho</a>
        </Button>
      }
    />
  );
}

async function ManifestDump() {
  const { connection } = await import("next/server");
  await connection();
  const manifest = await registry.getManifest().catch(() => null);
  return (
    <pre className="m-0 max-h-[420px] overflow-auto border-t p-5 font-mono text-xs leading-relaxed text-muted-foreground">
      {manifest ? JSON.stringify(manifest, null, 2) : "registry indisponível"}
    </pre>
  );
}
