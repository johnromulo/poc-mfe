import type { ReactNode } from "react";
import { fontVariables } from "@poc/vitrine-ui/fonts";
import { XRay } from "@poc/vitrine-ui/xray";
// Tokens e chrome vêm do design system do host; o CSS de cada componente remoto
// chega em runtime, publicado pelo registry.
import "@poc/vitrine-ui/tokens.css";
import "@poc/vitrine-ui/host.css";

export const metadata = {
  title: "Vitrine Viva · Checkout",
  description: "Micro front-end Checkout da POC de componentes entregues em runtime",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={fontVariables}>
      <body>
        {children}
        <XRay />
      </body>
    </html>
  );
}
