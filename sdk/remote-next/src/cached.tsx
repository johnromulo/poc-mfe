// Entrypoint separado: `use cache` só compila em apps com `cacheComponents: true`.
// Micro front-ends sem Cache Components importam apenas "@poc/remote-next".
import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { RemoteComponent, renderRemote, type RemoteProps } from "./RemoteComponent.js";
import type { RemoteSlotProps } from "./RemoteSlot.js";
import { registry } from "./registry.js";
import { effectiveLoading } from "./loading.js";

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

/** Configurações do app, em cache até a tela de configurações mudar algo (tag remote-settings). */
async function cachedHostSettings() {
  "use cache";
  cacheLife("max");
  cacheTag("remote-settings");
  return registry.hostSettings();
}

/**
 * Componente remoto entregue no modo de carregamento escolhido para este app (tela
 * /config/components). Versão para apps COM Cache Components (PPR):
 *   cache     → cache sob demanda (ISR): entra na casca da página já renderizado; o primeiro
 *               acesso (ou o build) preenche, revalida pelo perfil escolhido e quando sai versão
 *               nova. Página completa, sem depender de JS.
 *   streaming → <Suspense>: renderizado a cada requisição, chega depois da casca.
 * `perRequest`: o componente depende do usuário (cookie, sessão) e não pode ir para um cache
 * compartilhado — usa sempre streaming.
 */
export async function RemoteSlot({ loading = null, perRequest = false, ...p }: RemoteSlotProps & { perRequest?: boolean }) {
  const { mode, cacheLife: life } = effectiveLoading(await cachedHostSettings());
  if (mode === "cache" && !perRequest) return <CachedRemoteComponent {...p} life={life} />;
  return (
    <Suspense fallback={loading}>
      <RemoteComponent {...p} />
    </Suspense>
  );
}
