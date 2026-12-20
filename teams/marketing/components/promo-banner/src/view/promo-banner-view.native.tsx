// Visual do banner no app: o mesmo desenho da web (verde sinal, grade e título display) com as
// primitivas do design system nativo. Os valores (cores, fontes, raio) vêm dos mesmos tokens.
import { useEffect, useRef } from "react";
import { Animated, Txt, View, colors, radius, space } from "@poc/ui-native";
import type { PromoBannerProps } from "../contracts.js";

const GRID = Array.from({ length: 9 }, (_, i) => i);

export function PromoBannerView({ title, subtitle, eyebrow }: PromoBannerProps) {
  return (
    <View
      accessibilityRole="header"
      accessibilityLabel={title}
      style={{
        minHeight: 260,
        justifyContent: "flex-end",
        overflow: "hidden",
        borderRadius: radius.xl,
        backgroundColor: colors.signal,
        paddingHorizontal: space(5.5),
        paddingTop: space(10),
        paddingBottom: space(8),
      }}
    >
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-around" }}>
        {GRID.map((i) => (
          <View key={i} style={{ width: 1, backgroundColor: colors.signalInk, opacity: 0.12 }} />
        ))}
      </View>
      {eyebrow ? (
        <View
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: space(2),
            marginBottom: space(5),
            borderWidth: 1,
            borderColor: "rgba(13, 26, 8, 0.3)",
            backgroundColor: "rgba(13, 26, 8, 0.1)",
            borderRadius: radius.full,
            paddingHorizontal: space(2.5),
            paddingVertical: space(1),
          }}
        >
          <LiveDot />
          <Txt variant="mono" size={12} color="signalInk">
            {eyebrow}
          </Txt>
        </View>
      ) : null}
      <Txt variant="display" weight={700} size={40} color="signalInk" style={{ maxWidth: 300, lineHeight: 40 }}>
        {title}
      </Txt>
      {subtitle ? (
        <Txt size={17} color="signalInk" alpha={0.75} style={{ marginTop: space(5), maxWidth: 340 }}>
          {subtitle}
        </Txt>
      ) : null}
    </View>
  );
}

/** Ponto "ao vivo": o conteúdo veio do registry em runtime. */
function LiveDot() {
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
  return <Animated.View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.signalInk, opacity: pulse }} />;
}
