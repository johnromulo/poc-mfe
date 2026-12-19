import type { ReactNode } from "react";
import { fontVariables } from "@poc/ui/fonts";
import { XRay } from "@poc/ui/xray";
import "./globals.css";

export const metadata = {
  title: "Vitrine Viva · Home",
  description: "Micro front-end Home da POC de componentes entregues em runtime",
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
