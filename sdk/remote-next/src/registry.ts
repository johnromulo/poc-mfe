import "server-only";
import path from "node:path";
import { createFileVersionStore, createRemoteRegistry, type RemoteRegistry } from "@poc/remote-runtime/server";
import { RemoteClient } from "./RemoteClient.js";

// Singleton por processo (sobrevive ao HMR em dev).
const g = globalThis as unknown as { __remoteRegistry?: RemoteRegistry };

export const registry =
  g.__remoteRegistry ??
  (g.__remoteRegistry = createRemoteRegistry({
    registryUrl: process.env.REMOTE_REGISTRY_URL!,
    publicKey: process.env.REMOTE_REGISTRY_PUBLIC_KEY!,
    allowedOrigins: [process.env.REMOTE_REGISTRY_URL!, process.env.REMOTE_RSC_URL!]
      .filter(Boolean)
      .map((u) => new URL(u).origin),
    // referência "use client" do host que materializa os componentes de cliente remotos
    clientComponent: RemoteClient,
    manifestTtlMs: 2_000,
    timeoutMs: 1_500,
    // versão escolhida de cada componente neste micro front-end (tela /config/components).
    // Arquivo local por padrão; com várias instâncias, use um store compartilhado.
    versions: createFileVersionStore(process.env.REMOTE_VERSIONS_FILE ?? path.join(process.cwd(), ".remote", "versions.json")),
  }));
