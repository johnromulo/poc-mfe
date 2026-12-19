export type HydrateMode = false | "visible" | "idle" | "eager";
export interface Artifact { url: string; integrity: string; size: number }
export interface RenderResult {
  name: string;
  version: string;
  html: string;
  hydrate: HydrateMode;
  client: Artifact | null;
  /** host:porta de onde o bundle veio (mostrado no Raio-X) */
  origin: string;
  renderMs: number;
}
export interface ClientDescriptor {
  name: string;
  version: string;
  artifact: Artifact;
  origin: string;
  allowedOrigins: string[];
}
export interface RemoteRegistry {
  getManifest(): Promise<any>;
  refresh(): Promise<any>;
  render(name: string, props?: Record<string, unknown>): Promise<RenderResult>;
  renderRSC(name: string, props?: Record<string, unknown>): Promise<{ tree: unknown; version: string; origin: string }>;
  describeClient(name: string): Promise<ClientDescriptor>;
  stylesFor(name: string): Promise<Artifact[]>;
  kindOf(name: string): Promise<"island" | "client" | "rsc">;
  allowedOrigins: string[];
}
export class RemoteError extends Error { code: string }
export function createRemoteRegistry(opts: {
  registryUrl: string;
  publicKey: string;
  allowedOrigins?: string[];
  manifestTtlMs?: number;
  timeoutMs?: number;
  maxModules?: number;
  clientComponent?: unknown;
  streamTimeoutMs?: number;
}): RemoteRegistry;
