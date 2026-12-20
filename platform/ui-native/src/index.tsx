// @poc/ui-native — design system do app mobile. Mesmos tokens da web (@poc/tokens): o que muda
// é só a renderização (React Native em vez de DOM + Tailwind). Os componentes remotos importam
// TUDO de visual daqui (inclusive as primitivas do React Native), e o app entrega este pacote
// no shared scope: um tema só para a tela inteira, como o tokens.css do host na web.
import { useEffect, useRef, type ReactNode } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { colors, radius, space, type ColorToken } from "@poc/tokens";

// Desenho vetorial (traçados, ícones): os componentes usam daqui, o app entrega o react-native-svg
export { default as Svg, Circle, G, Line, Path, Rect } from "react-native-svg";

export { colors, radius, space, fontSize, tokens } from "@poc/tokens";
export type { ColorToken } from "@poc/tokens";
// Primitivas: os componentes não importam react-native direto (o app controla a versão)
export {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
export type { ImageStyle, StyleProp, TextStyle, ViewStyle } from "react-native";

// ------------------------------------------------------------------ tipografia

/**
 * Famílias por peso. No React Native cada peso é uma fonte registrada: o app carrega estas, com
 * estes nomes (são os do @expo-google-fonts), e a web usa as mesmas faces pelo next/font.
 */
export const FONT = {
  sans: { 400: "InstrumentSans_400Regular", 500: "InstrumentSans_500Medium", 600: "InstrumentSans_600SemiBold" },
  display: { 600: "BricolageGrotesque_600SemiBold", 700: "BricolageGrotesque_700Bold" },
  mono: { 400: "JetBrainsMono_400Regular", 500: "JetBrainsMono_500Medium" },
} as const;

type Family = keyof typeof FONT;

export function fontFamily(family: Family, weight: number): string {
  const faces = FONT[family] as Record<number, string>;
  const available = Object.keys(faces).map(Number);
  const best = available.reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a));
  return faces[best]!;
}

export type TxtProps = {
  children?: ReactNode;
  variant?: Family;
  weight?: 400 | 500 | 600 | 700;
  size?: number;
  color?: ColorToken;
  /** opacidade do texto (equivale a text-foreground/70 na web) */
  alpha?: number;
  tabular?: boolean;
  numberOfLines?: number;
  testID?: string;
  style?: StyleProp<TextStyle>;
};

export function Txt({ children, variant = "sans", weight = 400, size = 15, color = "foreground", alpha, tabular, numberOfLines, testID, style }: TxtProps) {
  return (
    <Text
      testID={testID}
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: fontFamily(variant, weight),
          fontSize: size,
          color: colors[color],
          ...(alpha !== undefined ? { opacity: alpha } : {}),
          ...(variant === "display" ? { letterSpacing: -size * 0.03, lineHeight: size * 1.05 } : {}),
          ...(tabular ? { fontVariant: ["tabular-nums"] as TextStyle["fontVariant"] } : {}),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// ------------------------------------------------------------------ superfícies

export type CardProps = { children?: ReactNode; tone?: "card" | "primary" | "secondary"; style?: StyleProp<ViewStyle> };

export function Card({ children, tone = "card", style }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors[tone], borderColor: tone === "card" ? colors.border : "transparent" },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type BadgeProps = { children?: ReactNode; tone?: "signal" | "neutral" | "inverse" | "dark" | "warning" | "outline"; style?: StyleProp<ViewStyle> };

const BADGE: Record<NonNullable<BadgeProps["tone"]>, { bg: string; fg: ColorToken; border?: string }> = {
  signal: { bg: colors.signal, fg: "signalInk" },
  neutral: { bg: colors.secondary, fg: "foreground" },
  inverse: { bg: colors.primary, fg: "primaryForeground" },
  /** escuro sobre superfície clara (o selo do card claro na web: bg-primary-foreground text-primary) */
  dark: { bg: colors.primaryForeground, fg: "primary" },
  warning: { bg: colors.warning, fg: "primaryForeground" },
  outline: { bg: "transparent", fg: "mutedForeground", border: colors.border },
};

export function Badge({ children, tone = "neutral", style }: BadgeProps) {
  const t = BADGE[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg, borderColor: t.border ?? "transparent" }, style]}>
      {typeof children === "string" || typeof children === "number" ? (
        <Txt variant="mono" weight={500} size={11} color={t.fg}>
          {children}
        </Txt>
      ) : (
        children
      )}
    </View>
  );
}

// ------------------------------------------------------------------ ação

export type ButtonVariant = "default" | "signal" | "secondary" | "outline" | "ghost" | "inverse";
export type ButtonSize = "md" | "lg" | "icon";

const BUTTON: Record<ButtonVariant, { bg: string; fg: ColorToken; border?: string }> = {
  default: { bg: colors.primary, fg: "primaryForeground" },
  signal: { bg: colors.signal, fg: "signalInk" },
  secondary: { bg: colors.secondary, fg: "secondaryForeground" },
  outline: { bg: "transparent", fg: "foreground", border: colors.input },
  ghost: { bg: "transparent", fg: "foreground" },
  inverse: { bg: colors.primaryForeground, fg: "primary" },
};

export type ButtonProps = Omit<PressableProps, "style" | "children"> & {
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** cor do texto (sobrepõe a da variante) */
  color?: ColorToken;
  style?: StyleProp<ViewStyle>;
};

export function Button({ children, variant = "default", size = "md", color, disabled, style, ...rest }: ButtonProps) {
  const v = BUTTON[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        size === "lg" && styles.buttonLg,
        size === "icon" && styles.buttonIcon,
        { backgroundColor: v.bg, borderColor: v.border ?? "transparent", opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <Txt weight={600} size={size === "lg" ? 16 : 15} color={color ?? v.fg}>
          {children}
        </Txt>
      ) : (
        children
      )}
    </Pressable>
  );
}

// ------------------------------------------------------------------ carregamento

export type SkeletonProps = { width?: number | `${number}%`; height: number; rounded?: number; style?: StyleProp<ViewStyle> };

/** Bloco de carregamento (o "bg-shimmer" da web): reserva o espaço do conteúdo que vai chegar. */
export function Skeleton({ width = "100%", height, rounded = radius.md, style }: SkeletonProps) {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ width, height, borderRadius: rounded, backgroundColor: colors.secondary, opacity: pulse }, style]} />;
}

/** Linha divisória com a cor da borda do tema. */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  badge: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1),
  },
  button: {
    minHeight: 40,
    paddingHorizontal: space(4),
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space(2),
  },
  buttonLg: { minHeight: 48, paddingHorizontal: space(5) },
  buttonIcon: { width: 48, height: 48, minHeight: 48, paddingHorizontal: 0 },
});

// ------------------------------------------------------------------ ícones

/**
 * Os mesmos ícones da web (lucide, licença ISC): traçados 24×24, linha 2, pontas arredondadas.
 * Na web vêm do lucide-react; aqui, os mesmos desenhos em react-native-svg.
 */
const ICONS = {
  bag: ["M16 10a4 4 0 0 1-8 0", "M3.103 6.034h17.794", "M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"],
  minus: ["M5 12h14"],
  plus: ["M5 12h14", "M12 5v14"],
  check: ["M20 6 9 17l-5-5"],
  trash: ["M3 6h18", "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", "M10 11v6", "M14 11v6"],
  circleCheck: ["M9 12l2 2 4-4"],
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, color = "foreground", strokeWidth = 2 }: { name: IconName; size?: number; color?: ColorToken; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={colors[color]} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {name === "circleCheck" ? <Circle cx={12} cy={12} r={10} /> : null}
      {ICONS[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

// ------------------------------------------------------------------ versão do bundle

/**
 * A versão do componente em que ESTE bundle foi publicado (o registry injeta `__MFE_VERSION__` no
 * build nativo). Serve para a view reproduzir o layout que a mesma versão tem na web.
 */
export function since(version: string | undefined, min: string): boolean {
  if (!version) return true;
  const a = version.split(/[.-]/).map(Number);
  const b = min.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return true;
}

