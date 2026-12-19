// Entrypoint separado: `use cache` só compila em apps com `cacheComponents: true`.
// Micro front-ends sem Cache Components importam apenas "@poc/remote-next".
import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { RemoteComponent, renderRemote, type RemoteProps } from "./RemoteComponent.js";
import type { RemoteSlotProps } from "./RemoteSlot.js";
import { registry } from "./registry.js";
import { skeletonFor } from "./skeleton.js";
import { RemoteSkeleton } from "./RemoteSkeleton.js";
import { effectiveLoading, slotLoading, type PprSlotLoad } from "./loading.js";

type CacheProfile = "seconds" | "minutes" | "hours" | "days" | "weeks" | "max";

/**
 * Cacheado com `use cache` (Cache Components do Next 16): o resultado — HTML de ilha,
 * referência de cliente ou árvore RSC remota — vira entrada de cache com tag
 * `remote:<nome>`. Pode entrar na casca estática (PPR). O registry invalida a tag via
 * webhook assinado quando publica uma versão nova.
 */
export async function CachedRemoteComponent(p: RemoteProps & { life?: CacheProfile }) {
  "use cache";
  // os tipos de cacheLife são sobrecargas por perfil (gerados no build); a união precisa de cast
  cacheLife((p.life ?? "minutes") as "minutes");
  cacheTag("remote", `remote:${p.name}`);
  return renderRemote({ ...p, cached: true });
}

/**
 * Esqueleto em `use cache`: entra na casca estática (PPR) já com o HTML do cache local. Tag do
 * componente: versão nova (webhook) → esqueleto da versão nova.
 */
async function CachedRemoteSkeleton({ name }: { name: string }) {
  "use cache";
  cacheLife("max");
  cacheTag("remote", `remote:${name}`);
  await skeletonFor(name); // baixa e guarda no projeto, se ainda não estiver
  return <RemoteSkeleton name={name} />;
}

/** Configurações do app, em cache até a tela de configurações mudar algo (tag remote-settings). */
async function cachedHostSettings() {
  "use cache";
  cacheLife("max");
  cacheTag("remote-settings");
  return registry.hostSettings();
}

/**
 * Componente remoto entregue no modo declarado neste uso (`load`, `revalidate`) ou, sem ele, no
 * padrão do app (tela /config/components). Versão para apps COM Cache Components (PPR):
 *   cache     → cache sob demanda (ISR): entra na casca da página já renderizado; o primeiro
 *               acesso (ou o build) preenche, revalida pelo perfil escolhido e quando sai versão
 *               nova. Página completa, sem depender de JS.
 *   streaming → <Suspense>: renderizado a cada requisição, chega depois da casca.
 * `perRequest`: o componente depende do usuário (cookie, sessão) e não pode ir para um cache
 * compartilhado — usa sempre streaming.
 */
export type CachedRemoteSlotProps = RemoteSlotProps & {
  /** Modo deste uso. Sem `load`, vale o padrão do app (tela /config/components). */
  load?: PprSlotLoad;
  /** Revalidação do cache deste uso (só com load "cache"); sem ela, a do padrão do app. */
  revalidate?: "minutes" | "hours" | "days";
  perRequest?: boolean;
  /** nome deste local de uso (ex.: "home.banner"): permite trocar o modo dele pela tela */
  place?: string;
};

export async function RemoteSlot({ loading, perRequest = false, load, revalidate, place, ...p }: CachedRemoteSlotProps) {
  const settings = await cachedHostSettings();
  const { mode, cacheLife: life } = slotLoading(effectiveLoading(settings), { load, revalidate, perRequest, place }, undefined, settings.places);
  // cache: SEM <Suspense> de propósito — assim o Next espera o cache no build e o componente sai
  // pronto na casca (página completa, sem JS, sem CLS). Com um <Suspense> em volta ele adiaria o
  // componente para o streaming. O esqueleto é para o streaming.
  if (mode === "cache") return <CachedRemoteComponent {...p} life={life} />;
  const fallback = loading === undefined ? <CachedRemoteSkeleton name={p.name} /> : loading;
  return (
    <Suspense fallback={fallback}>
      <RemoteComponent {...p} />
    </Suspense>
  );
}
