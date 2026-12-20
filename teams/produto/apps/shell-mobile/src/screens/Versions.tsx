// Versões no app — o mesmo modelo da tela /config/components da web, para o celular:
//  - resumo (em uso, sempre a mais recente, atrás da mais recente, manifesto, hub)
//  - por componente: etiquetas (time, tipo, versões, quem ele usa, dados), versão em uso e status
//  - política: "Sempre a mais recente" ou "Fixar na versão" + Salvar (vale para este aparelho)
//  - PRÉVIA da versão escolhida antes de salvar (props de exemplo do time, mfe.preview)
//  - onde é usado no app (detectado sozinho) e o histórico das versões publicadas
// Salvar troca a tela na hora, sem loja: é o mesmo caminho da OTA.
import { useEffect, useState } from "react";
import { Remote, useRuntime, useRuntimeRevision, type NativeRemoteRuntime } from "@poc/remote-native";
import { Badge, Button, Card, Divider, Pressable, Txt, View, colors, radius, space } from "@poc/ui-native";
import { clearLocalCache, HUB, navigateTo } from "../runtime";

const time = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export function VersionsScreen() {
  const rt = useRuntime();
  useRuntimeRevision();
  const [checking, setChecking] = useState(false);
  const names = rt.nativeComponents();
  const resolved = names.map((n) => ({ n, r: rt.resolve(n)!, latest: rt.nativeVersions(n)[0]! }));
  const used = names.filter((n) => rt.usagesOf(n).length);
  const live = resolved.filter((x) => !x.r.pinned).length;
  const behind = resolved.filter((x) => x.r.version !== x.latest);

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
          Manifesto assinado pelo hub (Ed25519); cada bundle conferido por SRI antes de executar.
        </Txt>
        <Txt variant="mono" size={11} color={rt.lastError ? "destructive" : "faint"}>
          {rt.lastError
            ? `hub indisponível: ${rt.lastError} (usando o cache local)`
            : rt.lastCheck
              ? `última verificação ${new Date(rt.lastCheck).toLocaleTimeString("pt-BR")}`
              : "verificando…"}
        </Txt>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space(2) }}>
        <Fact label="em uso aqui" value={String(used.length)} />
        <Fact label="sempre a mais recente" value={String(live)} />
        <Fact label="atrás da mais recente" value={String(behind.length)} warn={behind.length > 0} />
        <Fact label="manifesto assinado" value={rt.manifest ? new Date(rt.manifest.issuedAt).toLocaleTimeString("pt-BR") : "—"} />
        <Fact label="hub" value={HUB.replace(/^https?:\/\//, "")} />
      </View>

      {behind.length ? (
        <View style={{ borderWidth: 1, borderColor: colors.warning, borderRadius: radius.md, padding: space(3) }}>
          <Txt size={13} color="warning">
            {behind.length === 1 ? `${behind[0]!.n} está numa versão anterior à mais recente.` : `${behind.length} componentes estão numa versão anterior à mais recente.`}
          </Txt>
        </View>
      ) : null}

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

      {rt.manifest && names.length === 0 ? (
        <Card style={{ padding: space(4), gap: space(1.5) }}>
          <Txt weight={600}>O hub não tem nada para o app mobile</Txt>
          <Txt size={13} color="mutedForeground">
            Nenhum componente publicado com bundle nativo (.native.js). Publique os times com o código atual (pnpm
            build:all, ou dev:all) e o app recebe as telas sozinho.
          </Txt>
        </Card>
      ) : null}

      {names.length ? (
        <View style={{ gap: space(1) }}>
          <Txt variant="display" weight={600} size={20}>
            Componentes e telas do app
          </Txt>
          <Txt size={13} color="mutedForeground">
            A escolha de versão vale para este aparelho.
          </Txt>
        </View>
      ) : null}

      {names.map((name) => (
        <ComponentCard key={name} name={name} />
      ))}

      <Button
        variant="ghost"
        color="mutedForeground"
        onPress={() => {
          clearLocalCache();
          void rt.reset();
        }}
      >
        Apagar cache local
      </Button>
    </View>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={{ width: "48.5%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space(2.5), gap: 2 }}>
      <Txt variant="mono" size={10} color="faint">
        {label.toUpperCase()}
      </Txt>
      <Txt variant="mono" weight={500} size={15} color={warn ? "warning" : "foreground"} numberOfLines={1}>
        {value}
      </Txt>
    </View>
  );
}

function Tag({ children, tone = "neutral" }: { children: string; tone?: "neutral" | "owner" | "live" | "warn" }) {
  const border = tone === "owner" ? colors.foreground : tone === "live" ? colors.signal : tone === "warn" ? colors.warning : colors.input;
  const color = tone === "live" ? "signal" : tone === "warn" ? "warning" : "foreground";
  return (
    <View style={{ borderWidth: 1, borderColor: border, borderRadius: radius.sm, paddingHorizontal: space(2), paddingVertical: space(1) }}>
      <Txt variant="mono" size={11} color={color}>
        {children}
      </Txt>
    </View>
  );
}

/** Quem oferece o contrato (o componente dono do dado), na versão mais nova que o oferece. */
function providerOf(rt: NativeRemoteRuntime, contract: string, version: number): string | null {
  for (const [n, c] of Object.entries(rt.manifest?.components ?? {})) {
    if (Object.values(c.versions).some((e) => e.provides?.[contract]?.version === version)) return n;
  }
  return null;
}

/** Card de um componente, como a linha da tela /config/components da web. */
function ComponentCard({ name }: { name: string }) {
  const rt = useRuntime();
  const r = rt.resolve(name);
  const versions = rt.nativeVersions(name);
  const all = rt.allVersions(name);
  const latest = versions[0];
  const savedMode: "latest" | "pinned" = r?.pinned ? "pinned" : "latest";
  const savedVersion = r?.pinned ?? latest;
  // rascunho da política (como o formulário da web): a prévia segue o rascunho antes de salvar
  const [mode, setMode] = useState<"latest" | "pinned">(savedMode);
  const [picked, setPicked] = useState<string | undefined>(savedVersion);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  useEffect(() => {
    setMode(savedMode);
    setPicked(savedVersion);
  }, [savedMode, savedVersion]);
  if (!r || !latest) return null;

  const record = rt.manifest!.components[name]!;
  const preview = rt.previewOf(name);
  const draftVersion = mode === "latest" ? latest : (picked ?? latest);
  const dirty = mode !== savedMode || (mode === "pinned" && picked !== savedVersion);
  const divergent = r.version !== latest;

  return (
    <Card style={{ padding: space(4), gap: space(4) }}>
      {/* identidade */}
      <View style={{ gap: space(2.5) }}>
        <Txt variant="mono" weight={500} size={18}>
          {name}
        </Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(1.5) }}>
          {record.owner ? <Tag tone="owner">{`time ${record.owner}`}</Tag> : null}
          <Tag>{r.entry.screen ? `tela "${r.entry.screen.title}"` : r.entry.kind}</Tag>
          <Tag>{`${all.length === 1 ? "1 versão" : `${all.length} versões`}${all.length !== versions.length ? ` · ${versions.length} no app` : ""}`}</Tag>
          {Object.entries(r.entry.uses ?? {}).map(([child, range]) => {
            const v = rt.resolve(child)?.version;
            return <Tag key={`u-${child}`} tone={v ? "neutral" : "warn"}>{`usa ${child} ${range} → ${v ?? "ausente"}`}</Tag>;
          })}
          {Object.entries(r.entry.requires ?? {}).map(([contract, req]) => {
            const owner = providerOf(rt, contract, req.version);
            return <Tag key={`r-${contract}`} tone={owner ? "neutral" : "warn"}>{`dados ${contract}@${req.version} ${owner ? `de ${owner}` : "sem dono"}`}</Tag>;
          })}
          {Object.entries(r.entry.provides ?? {}).map(([contract, p]) => (
            <Tag key={`p-${contract}`} tone="live">{`oferece ${contract}@${p.version}`}</Tag>
          ))}
          {(r.entry.events?.emits ?? []).map((e) => (
            <Tag key={`e-${e}`}>{`dispara ${e}`}</Tag>
          ))}
          {(r.entry.events?.listens ?? []).map((e) => (
            <Tag key={`l-${e}`}>{`escuta ${e}`}</Tag>
          ))}
          {Object.entries(r.entry.embeds ?? {}).map(([dep, v]) => (
            <Tag key={`m-${dep}`}>{`regra de ${dep}@${v}`}</Tag>
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space(2) }}>
          <Txt size={13} color="mutedForeground">
            em uso
          </Txt>
          <Txt variant="mono" weight={500} size={26}>
            {r.version}
          </Txt>
        </View>
      </View>

      {/* status */}
      <View style={{ gap: space(1.5) }}>
        <Badge tone={divergent ? "warning" : r.pinned ? "neutral" : "signal"}>
          {divergent ? "Divergente" : r.pinned ? "Fixado na mais recente" : "● Sempre a mais recente"}
        </Badge>
        <Txt size={14} color="mutedForeground">
          {divergent
            ? `Usa ${r.version}, mas já existe a ${latest}.`
            : r.pinned
              ? "Uma versão nova não entra sozinha: aparece aqui como divergência."
              : "Quando sair uma versão nova, este app passa a usá-la sozinho."}
        </Txt>
        {divergent ? (
          <Button variant="signal" style={{ alignSelf: "flex-start" }} onPress={() => void rt.setPin(name, null)}>
            {`Usar a ${latest}`}
          </Button>
        ) : null}
      </View>

      {/* política */}
      <View style={{ gap: space(2) }}>
        <Option selected={mode === "latest"} label="Sempre a mais recente" onPress={() => setMode("latest")} />
        <Option selected={mode === "pinned"} label="Fixar na versão" onPress={() => setMode("pinned")}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(1.5), paddingTop: space(2) }}>
            {all.map(({ version: v, native, backfill }) => {
              const active = mode === "pinned" && picked === v;
              if (!native) {
                return (
                  <View key={v} accessibilityLabel={`${name} ${v} só web`} style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.full, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, opacity: 0.6 }}>
                    <Txt variant="mono" size={12} color="faint">
                      {`${v} · só web`}
                    </Txt>
                  </View>
                );
              }
              return (
                <Pressable
                  key={v}
                  testID={`version-${name}-${v}`}
                  accessibilityLabel={`Fixar ${name} na ${v}`}
                  onPress={() => {
                    setMode("pinned");
                    setPicked(v);
                  }}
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
                    {v === latest ? `${v} (mais recente)` : backfill ? `${v} · retroativa` : v}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </Option>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Button
            testID={`save-${name}`}
            disabled={!dirty}
            onPress={() => {
              void rt.setPin(name, mode === "latest" ? null : (picked ?? latest));
              setSavedAt(Date.now());
            }}
          >
            Salvar
          </Button>
          {savedAt ? (
            <Txt size={12} color="faint">
              {`Alterado em ${time(savedAt)}`}
            </Txt>
          ) : null}
        </View>
      </View>

      {/* prévia da versão escolhida (antes de salvar) */}
      {preview ? (
        <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space(2), padding: space(3), borderBottomWidth: 1, borderColor: colors.border }}>
            <Txt size={13} color="mutedForeground" style={{ flexShrink: 1 }}>
              {"Prévia "}
              <Txt variant="mono" weight={500} size={13}>
                {draftVersion}
              </Txt>
              {draftVersion === latest ? <Txt size={13} color="signal">{" mais recente"}</Txt> : null}
            </Txt>
            <Txt size={11} color={dirty ? "warning" : "faint"} style={{ flexShrink: 1, textAlign: "right" }}>
              {dirty ? "ainda não salva: toque em Salvar" : "em uso no app"}
            </Txt>
          </View>
          <View style={{ padding: space(3), backgroundColor: colors.background }}>
            <View style={{ alignSelf: "center", width: "100%", maxWidth: preview.width ?? undefined }}>
              <Remote key={draftVersion} name={name} version={draftVersion} props={preview.props} placeholderHeight={240} />
            </View>
          </View>
        </View>
      ) : (
        <Txt size={12} color="faint">
          {r.entry.screen
            ? `Sem prévia: é uma tela inteira. Abra a aba "${r.entry.screen.title}" para ver.`
            : "Sem prévia: o componente não declara mfe.preview no package.json."}
        </Txt>
      )}

      <Usages name={name} />

      <History name={name} current={r.version} />
    </Card>
  );
}

/** Opção do seletor de política (o radio da web). */
function Option({ selected, label, onPress, children }: { selected: boolean; label: string; onPress: () => void; children?: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ borderWidth: 1, borderColor: selected ? colors.foreground : colors.border, borderRadius: radius.lg, padding: space(3) }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 2,
            borderColor: selected ? colors.signal : colors.input,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.signal }} /> : null}
        </View>
        <Txt size={15}>{label}</Txt>
      </View>
      {children}
    </Pressable>
  );
}

/** "Versões publicadas" (como o <details> da web): data, tamanho do bundle nativo e qual está em uso. */
function History({ name, current }: { name: string; current: string }) {
  const rt = useRuntime();
  const [open, setOpen] = useState(false);
  const all = rt.allVersions(name);
  return (
    <View style={{ gap: space(2) }}>
      <Divider />
      <Pressable accessibilityRole="button" onPress={() => setOpen((o) => !o)}>
        <Txt size={13} color="mutedForeground">
          {`${open ? "▾" : "▸"} Versões publicadas`}
        </Txt>
      </Pressable>
      {open && all.some((e) => e.backfill) ? (
        <Txt size={11} color="faint">
          Retroativa = versão anterior ao app: o bundle nativo foi acrescentado depois, a partir do primeiro código nativo do
          componente. A web dessa versão não mudou.
        </Txt>
      ) : null}
      {open
        ? all.map((e) => (
            <View key={e.version} style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
              <Txt variant="mono" weight={500} size={13} color={e.native ? "foreground" : "faint"}>
                {e.version}
              </Txt>
              <Txt size={12} color="faint" style={{ flex: 1 }}>
                {!e.native
                  ? `publicada ${time(e.publishedAt)} · só web (antes do app)`
                  : e.backfill
                    ? `publicada ${time(e.publishedAt)} · retroativa: bundle do app gerado depois (${kb(e.size)})`
                    : `publicada ${time(e.publishedAt)} · ${kb(e.size)}`}
              </Txt>
              {e.version === current ? (
                <Txt size={12} color="signal">
                  em uso
                </Txt>
              ) : null}
            </View>
          ))
        : null}
    </View>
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

