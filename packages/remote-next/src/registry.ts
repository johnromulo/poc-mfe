import "server-only";
import { createRemoteRegistry, type RemoteRegistry } from "@poc/remote-runtime/server";
import { RemoteClient } from "./RemoteClient";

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
  }));
