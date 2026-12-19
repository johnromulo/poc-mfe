// React Server Component REMOTO. Executa no servidor RSC do registry (não no host):
//  - é async e busca dados direto da "API privada" do catálogo
//  - usa <Suspense>: o cabeçalho chega na hora, a lista vem em streaming
//  - renderiza <ProductCard>, que é "use client" → vira referência de cliente no Flight,
//    e o host resolve para o bundle publicado (assinado + SRI) desse componente
//  - usa Card/Badge/Skeleton do shadcn (sem estado → rodam no servidor)
import type { ReactNode } from "react";
import { Suspense, type CSSProperties } from "react";
import { Badge } from "@poc/ui/components/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@poc/ui/components/card";
import { Skeleton } from "@poc/ui/components/skeleton";
import ProductCard from "@remotes/product-card";
import { getCatalog, type CatalogItem } from "./catalog";

type Props = { category: string; title?: string; columns?: number };

const grid = "grid list-none gap-3 p-0 m-0 grid-cols-2 md:gap-4 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]";

export default function ProductShelf({ category, title = "Vitrine", columns }: Props) {
  const at = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <Root>
      <Card aria-label={title} className="gap-4 bg-background py-4 shadow-none md:py-6">
        <CardHeader className="px-4 md:px-6">
          <CardTitle className="font-display text-xl tracking-[-0.01em]">{title}</CardTitle>
        </CardHeader>
        <CardContent className="px-4 md:px-6">
          <Suspense fallback={<Ghosts n={columns ?? 2} />}>
            <Shelf category={category} columns={columns} />
          </Suspense>
        </CardContent>
        <CardFooter className="border-t px-4 pt-3.5 font-mono text-xs text-muted-foreground md:px-6 [.border-t]:pt-3.5">
          renderizado no registry às {at}
        </CardFooter>
      </Card>
    </Root>
  );
}

function Ghosts({ n }: { n: number }) {
  return (
    <div className={grid} style={{ "--cols": n } as CSSProperties} aria-busy="true">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-[330px] rounded-xl border bg-shimmer animate-shimmer" />
      ))}
      <span className="sr-only">carregando catálogo do servidor do registry</span>
    </div>
  );
}

// estoque é dado server-only: vira um selo de texto aqui; o número cru não vai como prop
function Stock({ p }: { p: CatalogItem }) {
  if (p.stock === 0)
    return (
      <Badge variant="muted" className="text-faint">
        esgotado
      </Badge>
    );
  if (p.stock <= 3) return <Badge variant="warning">últimas unidades</Badge>;
  return <Badge variant="secondary">em estoque</Badge>;
}

async function Shelf({ category, columns }: { category: string; columns?: number }) {
  const items = await getCatalog(category);
  if (items.length === 0) return <p className="m-0 text-muted-foreground">Nenhum produto em “{category}”.</p>;
  return (
    <ul className={grid} style={{ "--cols": columns ?? items.length } as CSSProperties}>
      {items.map((p) => (
        <li key={p.id} className="flex min-w-0 flex-col gap-2.5">
          <ProductCard id={p.id} name={p.name} price={p.price} image={p.image} compact soldOut={p.stock === 0} />
          <Stock p={p} />
        </li>
      ))}
    </ul>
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
