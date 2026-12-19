"use client";

// Composição publicada: dados do time de catálogo (o motor entrega em `data`, buscados uma vez
// por requisição) + view + o product-card publicado, renderizado por <Remote>. O card NÃO entra
// neste bundle: o app o resolve na versão que escolheu e baixa uma vez para a página toda.
import type { ReactNode } from "react";
import { Remote, readData } from "@poc/remote-api";
import type { RecommendationsResult } from "@remotes/product-shelf/contracts";
import type { RecommendationsProps } from "./contracts.js";
import { CONTRACT } from "./core/copy.js";
import { RecommendationsView } from "./view/recommendations-view.js";

export type { RecommendationsProps } from "./contracts.js";

export default function Recommendations({ title, data }: RecommendationsProps) {
  const result = readData<RecommendationsResult>(data, CONTRACT);
  const at = result ? new Date(result.generatedAt).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" }) : undefined;
  return (
    <Root>
      <RecommendationsView
        title={title}
        generatedAt={at}
        items={(result?.items ?? []).map((p) => ({ ...p, lastUnits: p.stock === "last-units" }))}
        renderCard={(p) => <Remote name="product-card" props={{ id: p.id, name: p.name, price: p.price, image: p.image }} />}
      />
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="recommendations" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
