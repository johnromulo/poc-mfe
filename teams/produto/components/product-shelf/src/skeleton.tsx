// Esqueleto de carregamento da vitrine, publicado junto com a versão (mfe.skeleton). Só visual:
// o app mostra no lugar da vitrine enquanto ela chega, com as MESMAS medidas (título 28 px,
// card 396 px + selo de estoque 22 px, rodapé) — o espaço fica reservado e a página não pula.
import type { CSSProperties } from "react";
import { Card, CardContent, CardFooter, CardHeader } from "@poc/ui/components/card";
import { Skeleton } from "@poc/ui/components/skeleton";
import { SHELF_COPY as COPY } from "./core/copy.js";

const grid = "grid list-none gap-3 p-0 m-0 grid-cols-2 md:gap-4 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]";

export default function ProductShelfSkeleton() {
  return (
    <Card className="gap-4 bg-background py-4 shadow-none md:py-6" aria-busy="true">
      <CardHeader className="px-4 md:px-6">
        <Skeleton className="h-7 w-32" />
      </CardHeader>
      <CardContent className="px-4 md:px-6">
        <div className={grid} style={{ "--cols": 3 } as CSSProperties}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-w-0 flex-col gap-2.5">
              <Skeleton className="h-[396px] rounded-xl border" />
              <Skeleton className="h-[22px] w-24 rounded-full" />
            </div>
          ))}
        </div>
        <span className="sr-only">{COPY.loading}</span>
      </CardContent>
      <CardFooter className="border-t px-4 pt-3.5 md:px-6 [.border-t]:pt-3.5">
        <Skeleton className="h-4 w-56" />
      </CardFooter>
    </Card>
  );
}
