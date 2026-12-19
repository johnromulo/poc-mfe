import type { ReactNode } from "react";
import { fontVariables } from "@poc/ui/fonts";
import { XRay } from "@poc/ui/xray";
import "./globals.css";

export const metadata = {
  title: "Vitrine Viva · Meus pedidos",
  description: "Micro front-end do time de pedidos: rastreio, compre de novo e componentes de outros times",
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
