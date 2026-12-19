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

/** Modo que um uso pode declarar no código, por modelo de renderização. */
export type PprSlotLoad = "streaming" | "cache";
export type DynamicSlotLoad = "streaming" | "blocking";

/** Um <RemoteSlot> encontrado no código do app (lido no build pelo withRemoteComponents). */
export type SlotUsage = {
  file: string;
  line: number;
  route: string;
  name: string;
  /** nome do local de uso: sem ele, o modo deste uso não pode ser trocado pela tela */
  place?: string;
  load?: LoadingMode;
  revalidate?: CacheProfile;
  perRequest?: boolean;
};

export function slotUsages(): SlotUsage[] {
  try {
    return JSON.parse(process.env.REMOTE_SLOT_USAGES ?? "[]") as SlotUsage[];
  } catch {
    return [];
  }
}

export type SlotSource = "tela" | "código" | "padrão do app" | "por usuário";

type SlotInput = { load?: LoadingMode; revalidate?: CacheProfile; perRequest?: boolean; place?: string };

/**
 * O que vale para um uso, nesta ordem:
 *   1. perRequest → streaming (depende do usuário, nunca vai para cache compartilhado)
 *   2. a escolha feita na tela para o local (`place`)
 *   3. o `load` (e `revalidate`) declarado no código
 *   4. o padrão do app
 * Um modo que o local não aceita (ver placeModes) é ignorado e cai no próximo da lista.
 */
export function slotLoading(
  app: EffectiveLoading,
  slot: SlotInput,
  r: Rendering = rendering(),
  places: HostSettings["places"] = undefined,
): { mode: LoadingMode; cacheLife: CacheProfile; source: SlotSource } {
  if (slot.perRequest) return { mode: "streaming", cacheLife: app.cacheLife, source: "por usuário" };
  const ok = (m: LoadingMode) => placeModes(slot, r)[m].ok;
  const screen = slot.place ? places?.[slot.place] : undefined;
  if (screen && ok(screen.load)) return { mode: screen.load, cacheLife: screen.revalidate ?? slot.revalidate ?? app.cacheLife, source: "tela" };
  if (slot.load && ok(slot.load)) return { mode: slot.load, cacheLife: slot.revalidate ?? app.cacheLife, source: "código" };
  if (slot.load) console.warn(`[remote] modo "${slot.load}" não existe neste app (${r}); usando o padrão do app`);
  return { mode: app.mode, cacheLife: slot.revalidate ?? app.cacheLife, source: "padrão do app" };
}

export type PlaceModeOption = { ok: boolean; reason?: string };

/** Quais modos um local de uso aceita e, para os que não aceita, por quê e o que mudar. */
export function placeModes(slot: { perRequest?: boolean }, r: Rendering = rendering()): Record<LoadingMode, PlaceModeOption> {
  if (slot.perRequest) {
    const why =
      "Este uso depende do usuário (perRequest: cookie, sessão) e só pode ser streaming. Para liberar os outros modos, " +
      "tire a parte por usuário deste lugar (ex.: busque o dado do usuário no próprio componente, pelo browser).";
    return { streaming: { ok: true }, cache: { ok: false, reason: why }, blocking: { ok: false, reason: why } };
  }
  return r === "ppr"
    ? {
        streaming: { ok: true },
        cache: { ok: true },
        blocking: {
          ok: false,
          reason:
            "Este app usa Cache Components (PPR): o Next exige streaming em tudo que é dinâmico. Para bloqueante, use o " +
            "componente numa página de um app sem Cache Components; ou use cache sob demanda, que também entrega a página completa.",
        },
      }
    : {
        streaming: { ok: true },
        cache: {
          ok: false,
          reason:
            "Este app não usa Cache Components (cacheComponents no next.config), então não há cache de componente. " +
            "Para cache sob demanda, ligue cacheComponents no app (e troque o import para @poc/remote-next/cached).",
        },
        blocking: { ok: true },
      };
}
