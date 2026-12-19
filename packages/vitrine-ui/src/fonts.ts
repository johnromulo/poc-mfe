// Faces da direção "Sinal ao vivo", self-hosted pelo host via next/font (sem pedido a
// terceiros em runtime, compatível com a CSP `font-src 'self'`).
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700"], variable: "--vv-face-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--vv-face-body", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--vv-face-mono", display: "swap" });

/** Coloque no <html>: expõe as faces como variáveis lidas por tokens.css. */
export const fontVariables = [display.variable, body.variable, mono.variable].join(" ");
