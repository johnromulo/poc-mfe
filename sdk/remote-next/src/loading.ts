import type { HostSettings, LoadingMode, CacheProfile } from "@poc/remote-runtime/server";

/** Modelo de renderização do app (definido pelo withRemoteComponents a partir do next.config). */
export type Rendering = "ppr" | "dynamic";
export const rendering = (): Rendering => (process.env.REMOTE_RENDERING === "ppr" ? "ppr" : "dynamic");

/**
 * Modos possíveis em cada modelo:
 *   ppr (Cache Components): o Next exige <Suspense> em volta do que é dinâmico → streaming ou cache.
 *   dynamic: não há cache de componente → streaming ou bloqueante.
 */
export function availableModes(r: Rendering = rendering()): LoadingMode[] {
  return r === "ppr" ? ["streaming", "cache"] : ["streaming", "blocking"];
}

export const defaultMode = (r: Rendering = rendering()): LoadingMode => (r === "ppr" ? "cache" : "blocking");

export type EffectiveLoading = { mode: LoadingMode; cacheLife: CacheProfile; configured: boolean };

/** O que vale de fato: o modo gravado, se este app suporta; senão o padrão do app. */
export function effectiveLoading(s: HostSettings, r: Rendering = rendering()): EffectiveLoading {
  const ok = s.loading !== undefined && availableModes(r).includes(s.loading);
  return { mode: ok ? s.loading! : defaultMode(r), cacheLife: s.cacheLife ?? "minutes", configured: ok };
}
