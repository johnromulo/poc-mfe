"use client";

import * as React from "react";

export type FrameMeta = {
  name: string;
  /** time dono do componente */
  owner?: string;
  version?: string;
  /** maior versão publicada (o Raio-X avisa quando o host está numa anterior) */
  latest?: string;
  kind: "island" | "client" | "rsc" | "?";
  hydrate: string;
  origin?: string;
  status: string;
  renderMs?: number;
  cached?: boolean;
};

/**
 * Fronteira DOM de um componente remoto do tipo client/rsc (a ilha tem a sua própria).
 * Só carrega metadados em data-remote-* (lidos pelo Raio-X do host) — não muda o layout
 * além de ser um bloco.
 */
export function RemoteFrame({ meta, children }: { meta: FrameMeta; children: React.ReactNode }) {
  const [status, setStatus] = React.useState(meta.status);
  React.useEffect(() => {
    // "client": o componente faz parte da árvore do host → hidratou junto com ela
    if (meta.kind === "client") setStatus("hydrated");
  }, [meta.kind]);
  return (
    <div
      className="rt-boundary"
      data-remote-name={meta.name}
      data-remote-owner={meta.owner}
      data-remote-version={meta.version}
      data-remote-latest={meta.latest}
      data-remote-kind={meta.kind}
      data-remote-hydrate={meta.hydrate}
      data-remote-origin={meta.origin}
      data-remote-status={status}
      data-remote-render-ms={meta.renderMs}
      data-remote-cache={meta.cached ? "use cache" : undefined}
    >
      {children}
    </div>
  );
}
