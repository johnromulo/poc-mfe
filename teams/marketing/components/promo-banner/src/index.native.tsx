// Composição do APP MOBILE: a mesma do index.tsx (só a view, sem regra), sem a raiz de CSS da web.
// O build nativo do registry troca ./view/promo-banner-view.js pelo arquivo .native.
import type { PromoBannerProps } from "./contracts.js";
import { PromoBannerView } from "./view/promo-banner-view.js";

export type { PromoBannerProps } from "./contracts.js";

export default function PromoBanner(props: PromoBannerProps) {
  return <PromoBannerView {...props} />;
}
