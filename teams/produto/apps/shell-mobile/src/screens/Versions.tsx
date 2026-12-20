// Versões no app: o que o hub publicou para o mobile, qual versão está em uso, a PRÉVIA de cada
// versão (com os props de exemplo do time, mfe.preview) e o botão para usar/voltar uma versão
// (como a tela /config/components da web). Usar atualiza a tela na hora, sem loja: é o caminho da OTA.
import { useState } from "react";
import { Remote, useRuntime, useRuntimeRevision } from "@poc/remote-native";
import { Badge, Button, Card, Pressable, Txt, View, colors, radius, space } from "@poc/ui-native";
import { clearLocalCache, HUB, navigateTo } from "../runtime";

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

      {names.map((name) => (
        <ComponentCard key={name} name={name} />
      ))}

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

/** Card de um componente: versão em uso, versões publicadas e a prévia da versão tocada. */
function ComponentCard({ name }: { name: string }) {
  const rt = useRuntime();
  const [previewing, setPreviewing] = useState<string | null>(null);
  const r = rt.resolve(name);
  if (!r) return null;
  const versions = rt.nativeVersions(name);
  const latest = versions[0];
  const preview = rt.previewOf(name);
  const screen = r.entry.screen;

  return (
    <Card style={{ padding: space(4), gap: space(3) }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space(2) }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Txt weight={600}>{screen ? `${name} · tela "${screen.title}"` : name}</Txt>
          <Txt variant="mono" size={11} color="faint">
            {`time ${r.owner ?? "?"} · ${r.pinned ? "fixada neste app" : "segue a mais nova"}`}
          </Txt>
        </View>
        <Badge tone={r.pinned ? "warning" : "signal"}>{r.version}</Badge>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
        {versions.map((v) => {
          const active = v === r.version;
          const open = v === previewing;
          return (
            <Pressable
              key={v}
              testID={`version-${name}-${v}`}
              accessibilityLabel={`Prévia de ${name} ${v}`}
              onPress={() => setPreviewing(open ? null : v)}
              style={{
                paddingHorizontal: space(3),
                paddingVertical: space(1.5),
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: open ? colors.foreground : active ? colors.signal : colors.border,
                backgroundColor: active ? colors.signalDim : "transparent",
              }}
            >
              <Txt variant="mono" size={12} color={open ? "foreground" : active ? "signal" : "mutedForeground"}>
                {`${v}${v === latest ? " · mais nova" : ""}${active ? " · em uso" : ""}`}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      <Usages name={name} />

      {previewing === null ? (
        <Txt size={12} color="faint">
          Toque numa versão para ver a prévia antes de usar.
        </Txt>
      ) : (
        <View style={{ gap: space(3), borderTopWidth: 1, borderColor: colors.border, paddingTop: space(3) }}>
          <View style={{ gap: 2 }}>
            <Txt variant="mono" size={12} color="mutedForeground">
              {`PRÉVIA · ${name}@${previewing}`}
            </Txt>
            <Txt variant="mono" size={11} color="faint">
              {preview ? "props de exemplo do time" : "sem props de exemplo"}
            </Txt>
          </View>
          <View
            style={{
              alignSelf: "center",
              width: "100%",
              maxWidth: preview?.width ?? undefined,
              borderWidth: 1,
              borderStyle: "dashed",
              borderColor: colors.input,
              borderRadius: radius.xl,
              padding: space(2),
              backgroundColor: colors.background,
            }}
          >
            <Remote key={previewing} name={name} version={previewing} props={preview?.props ?? {}} placeholderHeight={screen ? 420 : 240} />
          </View>
          <View style={{ flexDirection: "row", gap: space(2) }}>
            <Button
              variant="signal"
              testID={`use-${name}`}
              disabled={previewing === r.version}
              style={{ flex: 1 }}
              onPress={() => {
                void rt.setPin(name, previewing === latest ? null : previewing);
                setPreviewing(null);
              }}
            >
              {previewing === r.version ? "Já está em uso" : "Usar esta versão"}
            </Button>
            <Button variant="outline" onPress={() => setPreviewing(null)}>
              Fechar
            </Button>
          </View>
        </View>
      )}
    </Card>
  );
}

/**
 * "Em uso no app": em que tela (e por qual caminho de <Remote>) o componente aparece. Detectado sozinho:
 * o `uses` sai do código na publicação e o <Remote> do app registra onde foi montado. Tocar leva à tela.
 */
function Usages({ name }: { name: string }) {
  const rt = useRuntime();
  const usages = rt.usagesOf(name);
  return (
    <View style={{ gap: space(1.5) }}>
      <Txt variant="mono" size={11} color="mutedForeground">
        EM USO NO APP
      </Txt>
      {usages.length === 0 ? (
        <Txt size={13} color="faint">
          Nenhuma tela do app usa este componente agora.
        </Txt>
      ) : (
        usages.map((u) => (
          <Pressable
            key={`${u.where}:${u.chain.join(">")}`}
            disabled={!u.path}
            accessibilityRole={u.path ? "link" : undefined}
            accessibilityLabel={u.path ? `Abrir a tela ${u.where}` : u.where}
            onPress={() => u.path && navigateTo(u.path)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space(2),
              paddingVertical: space(1.5),
              paddingHorizontal: space(2.5),
              borderRadius: radius.md,
              backgroundColor: pressed ? colors.secondary : colors.background,
            })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={13} weight={600}>
                {u.path ? `Tela "${u.where}"` : u.where}
              </Txt>
              <Txt variant="mono" size={11} color="faint">
                {u.chain.length === 1 && u.path ? "é a própria tela (aba)" : u.chain.join(" › ")}
              </Txt>
            </View>
            {u.path ? (
              <Txt size={13} color="mutedForeground">
                {"abrir ›"}
              </Txt>
            ) : null}
          </Pressable>
        ))
      )}
    </View>
  );
}

