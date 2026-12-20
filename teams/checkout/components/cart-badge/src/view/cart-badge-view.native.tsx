// Visual do contador e do minicarrinho no app: botão no cabeçalho + folha que sobe de baixo
// (o "flutuante" do celular). Mesmo texto (core/copy) e mesmo modelo de linhas da web. Como a web na
// largura de celular: ícone de sacola + número (o texto "Carrinho" fica só para leitor de tela).
// Cada versão segue a MESMA versão da web (__MFE_VERSION__): o minicarrinho entrou na 1.8.0; antes,
// tocar leva direto à tela do carrinho.
import { useEffect, useRef, useState } from "react";
import { Animated, Button, Divider, Icon, Image, Modal, Pressable, Txt, View, colors, radius, since, space } from "@poc/ui-native";
import { brl } from "@poc/commerce";
import { CART_BADGE_COPY as COPY } from "../core/copy.js";
import type { CartBadgeViewProps, MiniCartViewModel } from "./cart-badge-view.js";

export type { CartBadgeViewProps, MiniCartViewLine, MiniCartViewModel } from "./cart-badge-view.js";

declare const __MFE_VERSION__: string | undefined;
const MINI_CART = since(typeof __MFE_VERSION__ === "string" ? __MFE_VERSION__ : undefined, "1.8.0");

export function CartBadgeView({ count, href, miniCart, onOpen, onNavigate }: CartBadgeViewProps & { onNavigate?: (href: string) => void }) {
  const [open, setOpen] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const last = useRef(count);
  // "bump" quando o número sobe (como a animação da web)
  useEffect(() => {
    if (count > last.current) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.35, duration: 160, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      ]).start();
    }
    last.current = count;
  }, [count, scale]);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={COPY.aria(count)}
        testID="cart-badge"
        onPress={() => {
          if (!MINI_CART) return onNavigate?.(href);
          setOpen(true);
          onOpen?.();
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space(2),
          paddingLeft: space(3),
          paddingRight: space(1.5),
          height: 44,
          borderRadius: radius.full,
          backgroundColor: pressed ? colors.secondary : "transparent",
        })}
      >
        <Icon name="bag" size={22} />
        <Animated.View
          style={{
            minWidth: 28,
            height: 28,
            paddingHorizontal: space(2),
            borderRadius: radius.full,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: count ? colors.primary : colors.secondary,
            transform: [{ scale }],
          }}
        >
          <Txt weight={600} size={14} color={count ? "primaryForeground" : "mutedForeground"} tabular>
            {count}
          </Txt>
        </Animated.View>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Fechar" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }} />
        <View
          style={{
            backgroundColor: colors.popover,
            borderTopLeftRadius: radius.xl + 6,
            borderTopRightRadius: radius.xl + 6,
            borderTopWidth: 1,
            borderColor: colors.border,
            padding: space(5),
            paddingBottom: space(10),
            gap: space(4),
          }}
        >
          <MiniCart
            count={count}
            miniCart={miniCart}
            onCta={() => {
              setOpen(false);
              onNavigate?.(href);
            }}
          />
        </View>
      </Modal>
    </>
  );
}

function MiniCart({ count, miniCart, onCta }: { count: number; miniCart: MiniCartViewModel | null; onCta: () => void }) {
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Txt variant="display" weight={700} size={20}>
          {COPY.title}
        </Txt>
        <Txt size={14} color="mutedForeground" tabular>
          {COPY.items(miniCart?.totals.count ?? count)}
        </Txt>
      </View>

      {miniCart === null ? (
        <Txt size={14} color="mutedForeground">
          {COPY.loading}
        </Txt>
      ) : miniCart.lines.length === 0 ? (
        <Txt size={14} color="mutedForeground">
          {COPY.empty}
        </Txt>
      ) : (
        <>
          <View style={{ gap: space(3) }}>
            {miniCart.lines.map((l) => (
              <View key={l.id} style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                <View style={{ width: 48, height: 48, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.stage }}>
                  {l.imageSrc ? <Image source={{ uri: l.imageSrc }} style={{ width: 48, height: 48 }} resizeMode="contain" /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt size={14} weight={500} numberOfLines={1}>
                    {l.name}
                  </Txt>
                  <Txt size={12} color="mutedForeground" tabular>
                    {`${l.qty} × ${brl(l.price)}`}
                  </Txt>
                </View>
                <Txt size={14} weight={500} tabular>
                  {brl(l.price * l.qty)}
                </Txt>
              </View>
            ))}
          </View>
          {miniCart.hidden > 0 ? (
            <Txt size={12} color="mutedForeground">
              {COPY.more(miniCart.hidden)}
            </Txt>
          ) : null}
          <Divider />
          <View style={{ gap: space(1) }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
              <Txt size={14} color="mutedForeground">
                {COPY.subtotal}
              </Txt>
              <Txt variant="display" weight={700} size={18} tabular>
                {brl(miniCart.totals.subtotal)}
              </Txt>
            </View>
            <Txt size={12} color={miniCart.totals.missingForFreeShipping > 0 ? "mutedForeground" : "signal"}>
              {miniCart.totals.missingForFreeShipping > 0 ? COPY.missingForFreeShipping(brl(miniCart.totals.missingForFreeShipping)) : COPY.freeShipping}
            </Txt>
          </View>
        </>
      )}

      <Button size="lg" testID="mini-cart-cta" onPress={onCta}>
        {COPY.cta}
      </Button>
    </>
  );
}
