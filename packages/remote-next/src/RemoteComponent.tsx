import { preload } from "react-dom";
import { connection } from "next/server";
import type { ReactNode } from "react";
import type { Artifact, RemoteKind } from "@poc/remote-runtime/server";
import { registry } from "./registry.js";
import { RemoteIsland } from "./RemoteIsland.js";
import { RemoteClient } from "./RemoteClient.js";
import { RemoteBoundary } from "./RemoteBoundary.js";
import { RemoteFrame } from "./RemoteFrame.js";

export type RemoteMode = RemoteKind;

export type RemoteProps = {
  name: string;
  props?: Record<string, unknown>;
  fallback?: ReactNode;
  /** força um modo; padrão = `kind` declarado no manifesto */
  mode?: RemoteMode;
};

/**
 * Dinâmico (por request): resolve a versão atual no registry a cada requisição.
 * `connection()` diz ao Next que isto depende da request → fica fora da casca estática
 * (coloque dentro de <Suspense> quando usar Cache Components).
 */
export async function RemoteComponent(p: RemoteProps) {
  await connection();
  return renderRemote(p);
}

/**
 * CSS do componente, publicado pelo registry (imutável + SRI). Com `precedence`, o React 19
 * sobe o <link> para o <head>, deduplica por href e só revela o conteúdo depois que a
 * folha carregou (sem flash de conteúdo sem estilo, inclusive em streaming).
 */
function Styles({ sheets }: { sheets: Artifact[] }) {
  return (
    <>
      {sheets.map((s) => (
        <link key={s.url} rel="stylesheet" href={s.url} precedence="remote" integrity={s.integrity} crossOrigin="anonymous" />
      ))}
    </>
  );
}

export async function renderRemote({
  name,
  props = {},
  fallback = null,
  mode,
  cached = false,
  version,
  preview = false,
}: RemoteProps & {
  cached?: boolean;
  /** renderiza esta versão em vez da escolhida pelo host (prévia da tela de versões) */
  version?: string;
  /** prévia: ilha sem hidratação (HTML do SSR, sem JS nem efeitos como o carrinho) */
  preview?: boolean;
}) {
  const o = { version };
  const t0 = performance.now();
  try {
    // versão que ESTE host usa (política da tela /config/components) e a mais recente publicada
    const { entry, latest } = await registry.resolve(name, o);
    const kind = mode ?? entry.kind;
    const sheets = await registry.stylesFor(name, o);

    if (kind === "rsc") {
      // Árvore vinda do servidor RSC do registry; partes com <Suspense> chegam em streaming.
      const r = await registry.renderRSC(name, props, o);
      return (
        <>
          <Styles sheets={sheets} />
          <RemoteFrame
            meta={{
              name,
              version: r.version,
              latest,
              kind,
              hydrate: "nenhuma (Flight)",
              origin: r.origin,
              status: "streamed",
              renderMs: +(performance.now() - t0).toFixed(2),
              cached,
            }}
          >
            <RemoteBoundary name={name} fallback={fallback}>
              {r.tree as ReactNode}
            </RemoteBoundary>
          </RemoteFrame>
        </>
      );
    }

    if (kind === "client") {
      const remote = await registry.describeClient(name, o);
      return (
        <>
          <Styles sheets={sheets} />
          <RemoteFrame
            meta={{
              name,
              version: remote.version,
              latest,
              kind,
              hydrate: "com o host",
              origin: remote.origin,
              status: "ssr",
              cached,
            }}
          >
            <RemoteBoundary name={name} fallback={fallback}>
              <RemoteClient remote={remote} props={props} />
            </RemoteBoundary>
          </RemoteFrame>
        </>
      );
    }

    const r = await registry.render(name, props, o);
    if (r.client && !preview) {
      // Começa o download do JS em paralelo ao HTML (mesmo modo/SRI do fetch do loader).
      preload(r.client.url, { as: "fetch", crossOrigin: "anonymous", integrity: r.client.integrity });
    }
    return (
      <>
        <Styles sheets={sheets} />
        <RemoteIsland
          name={r.name}
          version={r.version}
          latest={r.latest}
          html={r.html}
          hydrate={preview ? false : r.hydrate}
          client={r.client}
          props={props}
          allowedOrigins={registry.allowedOrigins}
          origin={r.origin}
          renderMs={r.renderMs}
          cached={cached}
        />
      </>
    );
  } catch (err) {
    console.error(`[remote] falha ao renderizar "${name}":`, (err as Error).message);
    // A fronteira continua existindo (o Raio-X mostra o erro); o conteúdo é o fallback do host.
    return (
      <RemoteFrame meta={{ name, kind: mode ?? "?", hydrate: "—", status: "erro → fallback" }}>{fallback}</RemoteFrame>
    );
  }
}
