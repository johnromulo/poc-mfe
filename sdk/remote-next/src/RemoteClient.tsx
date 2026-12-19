"use client";

// Tipo "client": o componente remoto vira PARTE da árvore React do host (mesmo root,
// mesmos contexts, mesma transição), com SSR + hidratação. O bundle é carregado com
// React.use() — no SSR (Node) e no browser — e a hidratação espera o módulo chegar
// (selective hydration), mantendo o HTML do servidor na tela enquanto isso.
import * as React from "react";
import { preload } from "react-dom";
import { loadClientComponent } from "@poc/remote-runtime/client";
import { provideHostSharedScope } from "./shared.js";
import { NestedRemotes } from "./NestedRemote.js";
import type { NestedDescriptor } from "@poc/remote-runtime/client";

// Shared scope: no SSR é o React do SSR do Next; no browser, o React do browser.
provideHostSharedScope();

export type RemoteDescriptor = {
  name: string;
  version: string;
  artifact: { url: string; integrity: string; size: number };
  origin?: string;
  allowedOrigins: string[];
  /** filhos (<Remote>) na versão escolhida pelo app */
  nested?: NestedDescriptor[];
};

function Load({ remote, props }: { remote: RemoteDescriptor; props: Record<string, unknown> }) {
  const Comp = React.use(loadClientComponent(remote.artifact, remote));
  return (
    <NestedRemotes root={remote.name} nested={remote.nested} allowedOrigins={remote.allowedOrigins}>
      <Comp {...props} />
    </NestedRemotes>
  );
}

export function RemoteClient({ remote, props }: { remote: RemoteDescriptor; props: Record<string, unknown> }) {
  // no SSR vira <link rel=preload> no <head>: o browser baixa antes de hidratar
  preload(remote.artifact.url, { as: "fetch", crossOrigin: "anonymous" });
  return (
    <React.Suspense fallback={null}>
      <Load remote={remote} props={props} />
    </React.Suspense>
  );
}
