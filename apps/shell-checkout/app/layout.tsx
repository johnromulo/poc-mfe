import type { ReactNode } from "react";
import { fontVariables } from "@poc/ui/fonts";
import { XRay } from "@poc/ui/xray";
import "./globals.css";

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
