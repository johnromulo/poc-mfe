// Tokens da Vitrine Viva (direção "Sinal ao vivo"): a FONTE ÚNICA do design system.
// - web: `emit-css` gera dist/tokens.css (variáveis CSS que o tema shadcn/Tailwind lê)
// - mobile: o @poc/ui-native lê este objeto direto (StyleSheet)
// Mudou uma cor aqui = mudou nas duas plataformas.

export const colors = {
  // superfícies (grafite quente) e texto
  background: "#121212",
  foreground: "#eeeae2",
  card: "#1b1b1a",
  cardForeground: "#eeeae2",
  popover: "#1b1b1a",
  popoverForeground: "#eeeae2",
  // ação de compra: neutra e clara (o verde NÃO é cor de ação)
  primary: "#eeeae2",
  primaryForeground: "#141413",
  secondary: "#242422",
  secondaryForeground: "#eeeae2",
  muted: "#242422",
  mutedForeground: "#aba69b",
  accent: "#242422",
  accentForeground: "#eeeae2",
  destructive: "#ff6b5e",
  destructiveForeground: "#141413",
  border: "#34332f",
  /** também a borda forte (seletores de quantidade) */
  input: "#4a4944",
  ring: "#aba69b",
  // extensões da Vitrine Viva
  /** palco sob as fotos de produto */
  stage: "#161615",
  /** texto terciário (rodapé, desabilitado) */
  faint: "#8f8a80",
  /** estoque baixo */
  warning: "#f2b84b",
  // sinal: significa APENAS "isto chegou em runtime"
  signal: "#8cff6e",
  signalInk: "#0d1a08",
  signalDim: "rgba(140, 255, 110, 0.16)",
  signalGlow: "rgba(140, 255, 110, 0.38)",
} as const;

export type ColorToken = keyof typeof colors;

/** Raio base em px (a web usa rem: 10px = 0.625rem). */
export const radius = { base: 10, sm: 6, md: 8, lg: 10, xl: 14, full: 999 } as const;

/** Escala de espaçamento (px) — a mesma do Tailwind (1 = 4px). */
export const space = (n: number) => n * 4;

/** Famílias: a web carrega por next/font; o app nativo por expo-font, com os mesmos nomes. */
export const fonts = {
  sans: "Instrument Sans",
  display: "Bricolage Grotesque",
  mono: "JetBrains Mono",
} as const;

export const fontSize = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, "2xl": 24, "3xl": 30 } as const;

export const tokens = { colors, radius, fonts, fontSize, colorScheme: "dark" } as const;
export type Tokens = typeof tokens;

/** camelCase → --kebab-case (nome da variável CSS que o tema shadcn espera). */
export function cssVarName(token: string): string {
  return "--" + token.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
}

/** O CSS da web, gerado a partir destes tokens. */
export function toCss(): string {
  const lines = Object.entries(colors).map(([k, v]) => `  ${cssVarName(k)}: ${v};`);
  return [
    "/* GERADO por @poc/tokens (src/index.ts) — não edite: mude o token lá e rode o build. */",
    ":root {",
    `  color-scheme: ${tokens.colorScheme};`,
    `  --radius: ${radius.base / 16}rem;`,
    ...lines,
    "}",
    "",
  ].join("\n");
}
