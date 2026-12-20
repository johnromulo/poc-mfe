// App mobile da Vitrine Viva (Expo): UM app na loja, e cada time entrega as telas e os componentes
// dele em runtime (OTA), pelo hub. O app é só o "host": cabeçalho, abas, o motor e o design system.
// As abas vêm do manifesto (mfe.screen de cada time); só "Versões" é do próprio app.
import { useEffect, useRef, useState } from "react";
import type { ScrollViewInstance } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans";
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque";
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono";
import { Remote, RemoteProvider, useRuntimeRevision, type Update } from "@poc/remote-native";
import { Animated, Pressable, ScrollView, Skeleton, Txt, View, colors, space } from "@poc/ui-native";
import { runtime, setNavigator } from "./src/runtime";
import { VersionsScreen } from "./src/screens/Versions";

/** Tela do próprio app (não vem do hub). */
const VERSIONS = { path: "/config/components", title: "Versões" };

type Tab = { path: string; title: string; name?: string };

export default function App() {
  const [fontsLoaded] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });
  useEffect(() => {
    void runtime.start();
    return () => runtime.stop();
  }, []);

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return (
    <SafeAreaProvider>
      <RemoteProvider runtime={runtime}>
        <Shell />
      </RemoteProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  useRuntimeRevision();
  const [path, setPath] = useState("/");
  const scroll = useRef<ScrollViewInstance>(null);
  const tabs: Tab[] = [...runtime.screens().map((s) => ({ path: s.path, title: s.title, name: s.name })), VERSIONS];
  const current = tabs.find((t) => t.path === path) ?? tabs[0]!;

  useEffect(() => {
    // os componentes pedem caminhos da web ("/checkout"): o app leva para a tela que tem o caminho
    setNavigator((href) => {
      setPath(href);
      scroll.current?.scrollTo({ y: 0, animated: false });
    });
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      <StatusBar style="light" />
      <Header onBrand={() => setPath("/")} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: space(5), paddingBottom: space(10) }}>
        {current.name ? (
          <Remote key={current.name} name={current.name} placeholderHeight={560} />
        ) : current === VERSIONS ? (
          <VersionsScreen />
        ) : null}
        {!runtime.manifest ? <Skeleton height={560} /> : null}
      </ScrollView>
      <OtaToast />
      <TabBar tabs={tabs} current={current.path} onChange={setPath} />
    </SafeAreaView>
  );
}

function Header({ onBrand }: { onBrand: () => void }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: space(5),
        paddingVertical: space(2),
        borderBottomWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Pressable onPress={onBrand} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.signal }} />
        <Txt variant="display" weight={700} size={20}>
          Vitrine Viva
        </Txt>
      </Pressable>
      {/* o contador do carrinho é do time de checkout: componente remoto também */}
      <Remote name="cart-badge" place="Cabeçalho do app" placeholderHeight={44} props={{ href: "/checkout" }} fallback={<View />} />
    </View>
  );
}

function TabBar({ tabs, current, onChange }: { tabs: Tab[]; current: string; onChange: (path: string) => void }) {
  return (
    <SafeAreaView edges={["bottom"]} style={{ borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <View style={{ flexDirection: "row" }}>
        {tabs.map((t) => {
          const active = t.path === current;
          return (
            <Pressable
              key={t.path}
              testID={`tab-${t.path}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(t.path)}
              style={{ flex: 1, alignItems: "center", paddingVertical: space(3), gap: 4 }}
            >
              <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: active ? colors.signal : "transparent" }} />
              <Txt weight={active ? 600 : 400} size={13} color={active ? "foreground" : "mutedForeground"}>
                {t.title}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

/** Aviso de OTA: o hub publicou versão nova de um componente em uso e a tela já trocou. */
function OtaToast() {
  const [updates, setUpdates] = useState<Update[]>([]);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(
    () =>
      runtime.subscribe((e) => {
        if (e.type !== "manifest" || !e.updates.length || e.source !== "hub") return;
        const real = e.updates.filter((u) => u.from && u.to);
        if (!real.length) return;
        setUpdates(real);
        opacity.setValue(0);
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.delay(3800),
          Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]).start();
      }),
    [opacity],
  );
  if (!updates.length) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: space(5),
        right: space(5),
        bottom: 96,
        opacity,
        backgroundColor: colors.signal,
        borderRadius: 14,
        padding: space(3.5),
        gap: 2,
      }}
    >
      <Txt weight={600} color="signalInk">
        Atualização OTA aplicada
      </Txt>
      {updates.map((u) => (
        <Txt key={u.name} variant="mono" size={12} color="signalInk">
          {`${u.name} ${u.from} → ${u.to}`}
        </Txt>
      ))}
    </Animated.View>
  );
}
