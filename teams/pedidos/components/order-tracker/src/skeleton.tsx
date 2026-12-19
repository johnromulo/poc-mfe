// Esqueleto de carregamento do rastreio (mfe.skeleton): a mesma estrutura do componente (cabeçalho
// do pedido, 5 etapas, transportadora), com blocos da mesma altura no lugar do texto.
import { Card, CardContent, CardHeader } from "@poc/ui/components/card";
import { Skeleton } from "@poc/ui/components/skeleton";

export default function OrderTrackerSkeleton() {
  return (
    <Card className="gap-6 py-6 shadow-none" aria-busy="true" aria-label="Carregando o rastreio do pedido">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 px-6">
        <div>
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-1 h-5 w-72" />
        </div>
        <Skeleton className="h-[22px] w-32 rounded-full" />
      </CardHeader>
      <CardContent className="px-6">
        <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-5 md:gap-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="flex items-center gap-3 md:flex-col md:items-start md:gap-2.5">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <Skeleton className="h-5 w-20" />
            </li>
          ))}
        </ol>
        <div className="mt-5 border-t pt-4">
          <Skeleton className="h-4 w-64" />
        </div>
      </CardContent>
    </Card>
  );
}
