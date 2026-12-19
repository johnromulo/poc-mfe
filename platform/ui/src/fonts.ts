// Faces da direção "Sinal ao vivo", self-hosted pelo host via next/font (sem pedido a
// terceiros em runtime, compatível com a CSP `font-src 'self'`). theme.css lê as variáveis.
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-bricolage", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-instrument", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });

/** Coloque no <html>. */
export const fontVariables = [display.variable, body.variable, mono.variable].join(" ");
