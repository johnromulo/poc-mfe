import type { Artifact, HydrateMode } from "./server";
export function provideSharedScope(mods: Record<string, unknown>): void;
export function loadClientComponent(a: Artifact, o: { allowedOrigins: string[] }): Promise<any>;
export function scheduleHydration(el: Element, mode: Exclude<HydrateMode, false>, run: () => void): () => void;
