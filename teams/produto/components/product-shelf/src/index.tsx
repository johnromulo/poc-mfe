// React Server Component REMOTO (executa no servidor RSC do registry, não no app).
// Composição: catálogo (porta + API privada) → regra de estoque (core) → view.
//  - <Suspense>: o cabeçalho chega na hora, a lista vem em streaming
//  - o card é o product-card publicado ("use client" → referência de cliente no Flight): o app
//    o resolve na versão que ELE escolheu para o product-card
import type { ReactNode } from "react";
import { Suspense } from "react";
import ProductCard from "@produto/product-card";
import type { ProductShelfProps } from "./contracts.js";
import { stockLevel } from "./core/stock.js";
import { SHELF_COPY } from "./core/copy.js";
import { PrivateCatalogRepository, type CatalogRepository } from "./sdk/catalog-repository.js";
import { ProductShelfFrame, ProductShelfGhosts, ProductShelfGrid } from "./view/product-shelf-view.js";

export type { ProductShelfProps } from "./contracts.js";

const catalog: CatalogRepository = new PrivateCatalogRepository();

export default function ProductShelf({ category, title = SHELF_COPY.defaultTitle, columns }: ProductShelfProps) {
  const at = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <Root>
      <ProductShelfFrame title={title} footer={SHELF_COPY.renderedAt(at)}>
        <Suspense fallback={<ProductShelfGhosts n={columns ?? 2} />}>
          <Shelf category={category} columns={columns} />
        </Suspense>
      </ProductShelfFrame>
    </Root>
  );
}

async function Shelf({ category, columns }: { category: string; columns?: number }) {
  const items = await catalog.list(category);
  return (
    <ProductShelfGrid
      category={category}
      columns={columns}
      items={items.map((p) => {
        const stock = stockLevel(p.stock);
        return {
          id: p.id,
          stock,
          card: <ProductCard id={p.id} name={p.name} price={p.price} image={p.image} compact soldOut={stock === "sold-out"} />,
        };
      })}
    />
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="product-shelf" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
