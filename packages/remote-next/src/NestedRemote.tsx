"use client";

// <Remote> do lado do browser: entregue aos componentes remotos pelo shared scope
// (@poc/remote-api). Usa a MESMA regra e o MESMO markup do servidor (nestedBlockReason e
// nestedBoundaryProps), para o HTML do SSR e a hidratação concordarem.
import * as React from "react";
import {
  loadClientComponent,
  nestedBlockReason,
  nestedBoundaryProps,
  type NestedDescriptor,
} from "@poc/remote-runtime/client";

type NestedContextValue = {
  /** quem está acima (o primeiro é o componente que o app renderizou) */
  chain: readonly string[];
  byName: ReadonlyMap<string, NestedDescriptor>;
  allowedOrigins: string[];
};

const NestedContext = React.createContext<NestedContextValue | null>(null);

/** Envolve um componente remoto com os filhos que ele declarou (na versão escolhida pelo app). */
export function NestedRemotes({
  root,
  nested = [],
  allowedOrigins,
  children,
}: {
  root: string;
  nested?: NestedDescriptor[];
  allowedOrigins: string[];
  children: React.ReactNode;
}) {
  const value = React.useMemo(
    () => ({ chain: [root], byName: new Map(nested.map((d) => [d.name, d])), allowedOrigins }),
    [root, nested, allowedOrigins],
  );
  return <NestedContext.Provider value={value}>{children}</NestedContext.Provider>;
}

/** Baixa (com SRI) os bundles dos filhos; a ilha espera isso antes de hidratar. */
export function preloadNested(nested: NestedDescriptor[] = [], allowedOrigins: string[]) {
  return Promise.all(nested.filter((d) => d.artifact).map((d) => loadClientComponent(d.artifact!, { allowedOrigins })));
}

export function ClientRemote({ name, props = {}, fallback = null }: { name: string; props?: Record<string, unknown>; fallback?: React.ReactNode }) {
  const ctx = React.useContext(NestedContext);
  const chain = ctx?.chain ?? [];
  const d = ctx?.byName.get(name);
  const blocked = nestedBlockReason(name, chain, Boolean(d?.artifact));
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!blocked && ref.current) ref.current.dataset.remoteStatus = "hydrated";
  }, [blocked]);
  return (
    <div ref={ref} {...nestedBoundaryProps(name, chain[chain.length - 1], d, blocked)} suppressHydrationWarning>
      {blocked || !ctx || !d?.artifact ? (
        fallback
      ) : (
        <NestedContext.Provider value={{ ...ctx, chain: [...chain, name] }}>
          <LoadNested artifact={d.artifact} allowedOrigins={ctx.allowedOrigins} props={props} />
        </NestedContext.Provider>
      )}
    </div>
  );
}

function LoadNested({
  artifact,
  allowedOrigins,
  props,
}: {
  artifact: NonNullable<NestedDescriptor["artifact"]>;
  allowedOrigins: string[];
  props: Record<string, unknown>;
}) {
  // pré-carregado na ilha (não suspende); no tipo "client", o <Suspense> do RemoteClient cobre
  const Comp = React.use(loadClientComponent(artifact, { allowedOrigins }));
  return <Comp {...props} />;
}
