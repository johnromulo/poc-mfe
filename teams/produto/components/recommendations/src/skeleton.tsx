// Esqueleto de carregamento das recomendações (mfe.skeleton): grade de 4 cards com as medidas do
// product-card (446 px) + selo (22 px) e a linha de origem — reserva o espaço, sem CLS.
import { Skeleton } from "@poc/ui/components/skeleton";

export default function RecommendationsSkeleton() {
  return (
    <section aria-busy="true" aria-label="Carregando recomendações" className="flex flex-col gap-4">
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:gap-6 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex min-w-0 flex-col gap-2.5">
            <Skeleton className="h-[446px] rounded-xl border" />
            <Skeleton className="h-[22px] w-28 rounded-full" />
          </li>
        ))}
      </ul>
      <Skeleton className="h-4 w-64" />
    </section>
  );
}
