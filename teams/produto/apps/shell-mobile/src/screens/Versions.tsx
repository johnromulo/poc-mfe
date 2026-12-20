// Versões no app: o que o hub publicou para o mobile, qual versão está em uso e o botão para
// fixar/voltar uma versão (como a tela /config/components da web). Trocar aqui atualiza a tela
// na hora, sem loja: é o mesmo caminho da OTA.
import { useState } from "react";
import { useRuntime, useRuntimeRevision } from "@poc/remote-native";
import { Badge, Button, Card, Pressable, Txt, View, colors, radius, space } from "@poc/ui-native";
import { clearLocalCache, HUB } from "../runtime";

export function VersionsScreen() {
  const rt = useRuntime();
  useRuntimeRevision();
  const [checking, setChecking] = useState(false);
  const names = rt.nativeComponents();

  return (
    <View style={{ gap: space(5) }}>
      <View style={{ gap: space(1) }}>
        <Txt variant="mono" size={12} color="mutedForeground">
          OTA POR COMPONENTE
        </Txt>
        <Txt variant="display" weight={700} size={32}>
          Versões
        </Txt>
        <Txt size={14} color="mutedForeground">
          {`Hub ${HUB} · manifesto assinado (Ed25519) · cada bundle conferido por SRI.`}
        </Txt>
        <Txt variant="mono" size={11} color={rt.lastError ? "destructive" : "faint"}>
          {rt.lastError
            ? `hub indisponível: ${rt.lastError} (usando o cache local)`
            : rt.lastCheck
              ? `última verificação ${new Date(rt.lastCheck).toLocaleTimeString("pt-BR")}`
              : "verificando…"}
        </Txt>
      </View>

      <View style={{ flexDirection: "row", gap: space(2) }}>
        <Button
          variant="secondary"
          disabled={checking}
          onPress={async () => {
            setChecking(true);
            await rt.refresh();
            setChecking(false);
          }}
        >
          {checking ? "Verificando…" : "Verificar agora"}
        </Button>
        <Button variant={rt.xray ? "signal" : "outline"} onPress={() => rt.setXray(!rt.xray)}>
          {rt.xray ? "Raio-X ligado" : "Raio-X"}
        </Button>
      </View>

      {names.map((name) => {
        const r = rt.resolve(name)!;
        const versions = rt.nativeVersions(name);
        return (
          <Card key={name} style={{ padding: space(4), gap: space(3) }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ gap: 2 }}>
                <Txt weight={600}>{name}</Txt>
                <Txt variant="mono" size={11} color="faint">
                  {`time ${r.owner ?? "?"} · ${r.pinned ? "fixada neste app" : "segue a mais nova"}`}
                </Txt>
              </View>
              <Badge tone={r.pinned ? "warning" : "signal"}>{r.version}</Badge>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {versions.map((v) => {
                const active = v === r.version;
                return (
                  <Pressable
                    key={v}
                    onPress={() => void rt.setPin(name, v === versions[0] ? null : v)}
                    style={{
                      paddingHorizontal: space(3),
                      paddingVertical: space(1.5),
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: active ? colors.signal : colors.border,
                      backgroundColor: active ? colors.signalDim : "transparent",
                    }}
                  >
                    <Txt variant="mono" size={12} color={active ? "signal" : "mutedForeground"}>
                      {v === versions[0] ? `${v} · mais nova` : v}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        );
      })}

      <Button
        variant="ghost"
        color="mutedForeground"
        onPress={() => {
          clearLocalCache();
          void rt.refresh();
        }}
      >
        Apagar cache local
      </Button>
    </View>
  );
}
