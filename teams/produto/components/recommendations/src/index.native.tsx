// Composição do APP MOBILE: a mesma do index.tsx — dados do time de catálogo (o motor nativo busca
// catalog.recommendations@1 no loader do dono, via hub) + view + product-card por <Remote>. O card
// continua fora deste bundle: o app resolve a versão dele e baixa uma vez.
import { Remote, readData } from "@poc/remote-api";
import type { RecommendationsResult } from "@produto/product-shelf/contracts";
import type { RecommendationsProps } from "./contracts.js";
import { CONTRACT } from "./core/copy.js";
import { RecommendationsView } from "./view/recommendations-view.js";

export type { RecommendationsProps } from "./contracts.js";

export default function Recommendations({ title, data }: RecommendationsProps) {
  const result = readData<RecommendationsResult>(data, CONTRACT);
  const at = result ? new Date(result.generatedAt).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" }) : undefined;
  return (
    <RecommendationsView
      title={title}
      generatedAt={at}
      items={(result?.items ?? []).map((p) => ({ ...p, lastUnits: p.stock === "last-units" }))}
      renderCard={(p) => <Remote name="product-card" props={{ id: p.id, name: p.name, price: p.price, image: p.image, compact: true }} />}
    />
  );
}
