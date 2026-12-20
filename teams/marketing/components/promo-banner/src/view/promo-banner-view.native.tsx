// Visual do banner no app: o mesmo desenho da web (grade, traçado do "sinal" e título display), com as
// primitivas do design system nativo. Cada versão reproduz o layout da MESMA versão na web (o registry
// injeta a versão do bundle em __MFE_VERSION__):
//   1.2 escuro · 1.3 escuro + ponto "ao vivo" · 2.0–2.3 verde sinal · 2.4+ escuro com o verde de destaque
import { useEffect, useRef } from "react";
import { Animated, Path, Svg, Txt, View, colors, radius, since, space, type ColorToken } from "@poc/ui-native";
import type { PromoBannerProps } from "../contracts.js";

declare const __MFE_VERSION__: string | undefined;
const VERSION = typeof __MFE_VERSION__ === "string" ? __MFE_VERSION__ : undefined;
const ERA: "dark" | "green" | "signal" = since(VERSION, "2.4.0") ? "signal" : since(VERSION, "2.0.0") ? "green" : "dark";
const LIVE_DOT = since(VERSION, "1.3.0");

/** Paleta de cada época (as mesmas classes da web, em tokens). */
const THEME = {
  dark: { bg: colors.card, border: colors.border, grid: colors.border, gridOpacity: 1, trace: colors.input, traceWidth: 1.5, title: "foreground", sub: "mutedForeground", subAlpha: 1, pillBg: "rgba(18,18,18,0.6)", pillBorder: colors.border, pillText: "foreground", dot: colors.signal },
  green: { bg: colors.signal, border: "transparent", grid: colors.signalInk, gridOpacity: 0.15, trace: colors.signalInk, traceWidth: 2, title: "signalInk", sub: "signalInk", subAlpha: 0.75, pillBg: "rgba(13,26,8,0.1)", pillBorder: "rgba(13,26,8,0.3)", pillText: "signalInk", dot: colors.signalInk },
  signal: { bg: colors.card, border: colors.border, grid: colors.signal, gridOpacity: 0.15, trace: colors.signal, traceWidth: 2, title: "signal", sub: "mutedForeground", subAlpha: 1, pillBg: colors.signalDim, pillBorder: colors.signalGlow, pillText: "signal", dot: colors.signal },
} as const;

/** O mesmo traçado da web (onda que cresce perto do fim), calculado no render. */
function tracePath() {
  let d = "M0 200";
  for (let x = 0; x <= 1400; x += 10) {
    const env = Math.exp(-Math.pow((x - 980) / 170, 2));
    const y = 200 + Math.sin(x / 9) * 70 * env + Math.sin(x / 31) * 6;
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d;
}
const TRACE = tracePath();
const GRID = Array.from({ length: 13 }, (_, i) => (i + 1) * 100);

export function PromoBannerView({ title, subtitle, eyebrow }: PromoBannerProps) {
  const t = THEME[ERA];
  return (
    <View
      accessibilityRole="header"
      accessibilityLabel={title}
      style={{
        minHeight: 300,
        justifyContent: "flex-end",
        overflow: "hidden",
        borderRadius: radius.xl,
        backgroundColor: t.bg,
        borderWidth: 1,
        borderColor: t.border,
        paddingHorizontal: space(5.5),
        paddingTop: space(10),
        paddingBottom: space(9),
      }}
    >
      <Svg pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%" viewBox="0 0 1400 420" preserveAspectRatio="xMidYMid slice">
        {GRID.map((x) => (
          <Path key={x} d={`M${x} 0 V420`} stroke={t.grid} strokeOpacity={t.gridOpacity} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        <Path d={TRACE} fill="none" stroke={t.trace} strokeWidth={t.traceWidth} vectorEffect="non-scaling-stroke" />
      </Svg>
      {eyebrow ? (
        <View
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: space(2),
            marginBottom: space(5),
            borderWidth: 1,
            borderColor: t.pillBorder,
            backgroundColor: t.pillBg,
            borderRadius: radius.full,
            paddingHorizontal: space(2.5),
            paddingVertical: space(1),
          }}
        >
          {LIVE_DOT ? <LiveDot color={t.dot} /> : null}
          <Txt variant="mono" size={12} color={t.pillText as ColorToken}>
            {eyebrow}
          </Txt>
        </View>
      ) : null}
      <Txt variant="display" weight={700} size={40} color={t.title as ColorToken} style={{ maxWidth: 300, lineHeight: 40 }}>
        {title}
      </Txt>
      {subtitle ? (
        <Txt size={17} color={t.sub as ColorToken} alpha={t.subAlpha} style={{ marginTop: space(6), maxWidth: 340 }}>
          {subtitle}
        </Txt>
      ) : null}
    </View>
  );
}

/** Ponto "ao vivo" (1.3+): o conteúdo veio do registry em runtime. */
function LiveDot({ color }: { color: string }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.25, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color, opacity: pulse }} />;
}
