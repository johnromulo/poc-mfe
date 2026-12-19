"use client";

import * as React from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { loadClientComponent, scheduleHydration } from "@poc/remote-runtime/client";
import type { Artifact, HydrateMode, NestedDescriptor } from "@poc/remote-runtime/server";
import { NestedRemotes, preloadNested } from "./NestedRemote.js";
import { provideHostSharedScope } from "./shared.js";

// O host compartilha SUA instância de React (e a base do shadcn) com os remotos (singleton).
if (typeof window !== "undefined") {
  provideHostSharedScope();
}

type Props = {
  name: string;
  owner?: string;
  version: string;
  latest: string;
  /** filhos (<Remote>) na versão escolhida pelo app */
  nested?: NestedDescriptor[];
  html: string;
  hydrate: HydrateMode;
  client: Artifact | null;
  props: Record<string, unknown>;
  allowedOrigins: string[];
  origin: string;
  renderMs: number;
  cached?: boolean;
};

export function RemoteIsland({ name, owner, version, latest, nested, html, hydrate, client, props, allowedOrigins, origin, renderMs, cached }: Props) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [status, setStatus] = React.useState<"ssr" | "hydrated" | "error">("ssr");

  React.useEffect(() => {
    const el = ref.current;
    if (!el || !hydrate || !client) return;
    let root: Root | undefined;
    let cancelled = false;
    const cancel = scheduleHydration(el, hydrate, async () => {
      try {
        // o pai e os filhos declarados chegam juntos: a hidratação não espera download no meio
        const [Comp] = await Promise.all([loadClientComponent(client, { allowedOrigins }), preloadNested(nested, allowedOrigins)]);
        if (cancelled) return;
        // O React do host é dono do <div> com dangerouslySetInnerHTML; o root remoto não pode
        // usar esse mesmo nó. Movemos o HTML do SSR para um container filho e hidratamos nele.
        const container = document.createElement("div");
        container.style.display = "contents";
        while (el.firstChild) container.appendChild(el.firstChild);
        el.appendChild(container);
        root = hydrateRoot(
          container,
          <NestedRemotes root={name} nested={nested} allowedOrigins={allowedOrigins}>
            <Comp {...props} />
          </NestedRemotes>,
          { onRecoverableError: (e) => console.warn(`[remote:${name}] hydration`, e) },
        );
        setStatus("hydrated");
      } catch (e) {
        console.error(`[remote:${name}]`, e);
        setStatus("error"); // o HTML do SSR continua visível (degradação graciosa)
      }
    });
    return () => {
      cancelled = true;
      cancel();
      // unmount assíncrono evita desmontar durante o render do React do host
      if (root) queueMicrotask(() => root!.unmount());
    };
    // html/client.integrity mudam quando sai versão nova → re-hidrata
  }, [client?.integrity, html]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={ref}
      className="rt-boundary"
      data-remote-name={name}
      data-remote-owner={owner}
      data-remote-version={version}
      data-remote-latest={latest}
      data-remote-kind="island"
      data-remote-hydrate={hydrate || "nenhuma"}
      data-remote-origin={origin}
      data-remote-status={status}
      data-remote-render-ms={renderMs}
      data-remote-cache={cached ? "use cache" : undefined}
      // O React do host não gerencia os filhos: quem gerencia é o root remoto.
      dangerouslySetInnerHTML={{ __html: html }}
      suppressHydrationWarning
    />
  );
}
