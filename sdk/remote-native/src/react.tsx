// Lado React do motor nativo: <RemoteProvider>, <Remote> e a implementação de @poc/remote-api que
// o app entrega aos bundles (um componente remoto renderiza outro com o mesmo <Remote>).
import { Component, createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Skeleton, Txt, View, colors, radius } from "@poc/ui-native";
import type { LoadedRemote, NativeRemoteRuntime } from "./runtime.js";

const RuntimeContext = createContext<NativeRemoteRuntime | null>(null);
/** Componente remoto em volta (null = o próprio app): é assim que o motor sabe quem renderizou quem. */
const ParentContext = createContext<string | null>(null);

export function RemoteProvider({ runtime, children }: { runtime: NativeRemoteRuntime; children: ReactNode }) {
  return <RuntimeContext.Provider value={runtime}>{children}</RuntimeContext.Provider>;
}

export function useRuntime(): NativeRemoteRuntime {
  const rt = useContext(RuntimeContext);
  if (!rt) throw new Error("[mfe] <Remote> fora do <RemoteProvider>");
  return rt;
}

/** Re-renderiza a cada evento do motor (manifesto novo, versão fixada, Raio-X). */
export function useRuntimeRevision(): number {
  const rt = useRuntime();
  return useSyncExternalStore(rt.subscribe, rt.getRevision);
}

export type NativeRemoteProps = {
  name: string;
  props?: Record<string, unknown>;
  /** o que aparece se o componente falhar ou não tiver versão para o app */
  fallback?: ReactNode;
  /** altura reservada enquanto o componente chega (sem pulo de layout) */
  placeholderHeight?: number;
  /**
   * Versão exata (prévia na tela de versões). Sem ela, a versão em uso no app. Os filhos por
   * <Remote> seguem nas versões do app, como na prévia da web.
   */
  version?: string;
  /**
   * Onde o app renderiza este componente fora das telas (ex.: "Cabeçalho do app"), para a lista
   * "Em uso no app". Fica na mesma linha do <Remote>, como o `place` da web.
   */
  place?: string;
};

type State = { loaded: LoadedRemote; data: Record<string, unknown> | undefined } | null;

/**
 * Componente remoto no app. Versão = a fixada no app ou a mais nova com bundle nativo. Quando o
 * hub publica uma versão nova, a tela troca sozinha (a anterior fica até a nova estar pronta).
 */
export function Remote({ name, props = {}, fallback, placeholderHeight = 120, version, place }: NativeRemoteProps) {
  const rt = useRuntime();
  useRuntimeRevision();
  const parent = useContext(ParentContext);
  // Detecção automática do uso pelo app: montado direto pelo app (sem componente em volta), não é
  // uma tela (as telas vêm do manifesto) nem uma prévia de versão.
  const isScreen = Boolean(rt.resolve(name)?.entry.screen);
  useEffect(() => {
    if (parent === null && !version && !isScreen && rt.manifest) rt.noteHostUsage(name, place ?? "App");
  }, [rt, name, parent, version, isScreen, place]);
  const resolved = version ? rt.resolveAt(name, version) : rt.resolve(name);
  const [state, setState] = useState<State>(null);
  const [error, setError] = useState<string | null>(null);
  const propsKey = JSON.stringify(props);

  useEffect(() => {
    if (!resolved) return;
    let alive = true;
    setError(null);
    Promise.all([rt.load(name, version), rt.dataFor(name, props, version)]).then(
      ([loaded, data]) => {
        if (!alive) return;
        setError(null);
        setState({ loaded, data });
      },
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rt, name, resolved?.version, propsKey, version]);

  if (!resolved && rt.manifest) return <>{fallback ?? <Missing name={name} reason="sem versão para o app mobile no hub" />}</>;
  if (error && !state) return <>{fallback ?? <Missing name={name} reason={error} />}</>;
  if (!state) return <Skeleton height={placeholderHeight} rounded={radius.xl} />;

  const { Component: Comp } = state.loaded;
  const body = (
    <Boundary key={`${name}@${state.loaded.version}`} name={name} fallback={fallback}>
      <ParentContext.Provider value={name}>
        <Comp {...props} data={state.data} />
      </ParentContext.Provider>
    </Boundary>
  );
  return rt.xray && !version ? <XRay rt={rt} name={name} version={state.loaded.version} fromCache={state.loaded.fromCache}>{body}</XRay> : body;
}

/** Raio-X: moldura com nome@versão e o sinal verde quando a versão acabou de chegar (OTA). */
function XRay({ rt, name, version, fromCache, children }: { rt: NativeRemoteRuntime; name: string; version: string; fromCache: boolean; children: ReactNode }) {
  const arrived = rt.arrivedAt.get(name);
  const fresh = arrived !== undefined && Date.now() - arrived < 8000;
  return (
    <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: fresh ? colors.signal : colors.signalGlow, borderRadius: radius.xl, padding: 4 }}>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 4, paddingBottom: 4 }}>
        <View style={{ flexShrink: 1, backgroundColor: fresh ? colors.signal : colors.signalDim, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Txt variant="mono" weight={500} size={11} color={fresh ? "signalInk" : "signal"} numberOfLines={1}>
            {`${name}@${version}`}
          </Txt>
        </View>
        <Txt variant="mono" size={10} color="faint" numberOfLines={1} style={{ flexShrink: 1 }}>
          {fresh ? "chegou agora (OTA)" : fromCache ? "cache local" : "baixado do hub"}
        </Txt>
      </View>
      {children}
    </View>
  );
}

function Missing({ name, reason }: { name: string; reason: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: 12, gap: 4 }}>
      <Txt variant="mono" size={12} color="mutedForeground">
        {name}
      </Txt>
      <Txt size={13} color="faint">
        {reason}
      </Txt>
    </View>
  );
}

/** Erro dentro de um componente remoto não derruba a tela. */
class Boundary extends Component<{ name: string; fallback?: ReactNode; children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    if (this.state.error) return this.props.fallback ?? <Missing name={this.props.name} reason={this.state.error} />;
    return this.props.children;
  }
}

/** Mesmo `readData` da web. */
export function readData<T>(data: Readonly<Record<string, unknown>> | undefined, contract: string): T | undefined {
  return data?.[contract] as T | undefined;
}

/**
 * Implementação de @poc/remote-api no app mobile (vai no shared scope). `navigate` recebe os
 * caminhos que os componentes pedem (ex.: "/checkout") e o app leva para a tela dele.
 */
export function createRemoteApi(navigate: (href: string) => void) {
  return { Remote, readData, navigate };
}
