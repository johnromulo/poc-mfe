// Island SEM hidratação: o registry renderiza o HTML e o browser não baixa JS nenhum.
// Composição publicada: só a view (o banner não tem regra de negócio nem porta).
import type { ReactNode } from "react";
import type { PromoBannerProps } from "./contracts.js";
import { PromoBannerView } from "./view/promo-banner-view.js";

export type { PromoBannerProps } from "./contracts.js";

export default function PromoBanner(props: PromoBannerProps) {
  return (
    <Root>
      <PromoBannerView {...props} />
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="promo-banner" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
