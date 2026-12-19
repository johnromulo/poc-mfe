// React Server Component REMOTO. Executa no servidor RSC do registry (não no host):
//  - é async e busca dados direto da "API privada" do catálogo
//  - usa <Suspense>: o cabeçalho chega na hora, a lista vem em streaming
//  - renderiza <ProductCard>, que é "use client" → vira referência de cliente no Flight,
//    e o host resolve para o bundle publicado (assinado + SRI) desse componente
import { Suspense, type CSSProperties } from "react";
import ProductCard from "@remotes/product-card";
import { getCatalog, type CatalogItem } from "./catalog";

type Props = { category: string; title?: string; columns?: number };

export default function ProductShelf({ category, title = "Vitrine", columns }: Props) {
  const at = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <section className="vv-rsc-shelf" aria-label={title}>
      <header className="vv-rsc-shelf__head">
        <h3 className="vv-rsc-shelf__title">{title}</h3>
      </header>
      <Suspense fallback={<Skeleton n={columns ?? 2} />}>
        <Shelf category={category} columns={columns} />
      </Suspense>
      <p className="vv-rsc-shelf__stamp">renderizado no registry às {at}</p>
    </section>
  );
}

function Skeleton({ n }: { n: number }) {
  return (
    <div className="vv-rsc-shelf__items" style={{ "--cols": n } as CSSProperties} aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="vv-rsc-shelf__ghost" />
      ))}
      <span className="vv-rsc-shelf__sr">carregando catálogo do servidor do registry</span>
    </div>
  );
}

// estoque é dado server-only: vira um selo de texto aqui; o número cru não vai como prop
function stockLabel(p: CatalogItem): [string, string] {
  if (p.stock === 0) return ["esgotado", "vv-rsc-shelf__stock--out"];
  if (p.stock <= 3) return ["últimas unidades", "vv-rsc-shelf__stock--low"];
  return ["em estoque", ""];
}

async function Shelf({ category, columns }: { category: string; columns?: number }) {
  const items = await getCatalog(category);
  if (items.length === 0) return <p className="vv-rsc-shelf__empty">Nenhum produto em “{category}”.</p>;
  return (
    <ul className="vv-rsc-shelf__items" style={{ "--cols": columns ?? items.length } as CSSProperties}>
      {items.map((p) => {
        const [label, mod] = stockLabel(p);
        return (
          <li key={p.id} className="vv-rsc-shelf__item">
            <ProductCard id={p.id} name={p.name} price={p.price} image={p.image} compact soldOut={p.stock === 0} />
            <span className={`vv-rsc-shelf__stock ${mod}`}>{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
