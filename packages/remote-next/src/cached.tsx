// Entrypoint separado: `use cache` só compila em apps com `cacheComponents: true`.
// Micro front-ends sem Cache Components importam apenas "@poc/remote-next".
import { cacheLife, cacheTag } from "next/cache";
import { renderRemote, type RemoteProps } from "./RemoteComponent.js";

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

