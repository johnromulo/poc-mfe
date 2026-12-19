import { Suspense, type ReactNode } from "react";
import { RemoteComponent, type RemoteProps } from "./RemoteComponent.js";
import { registry } from "./registry.js";
import { RemoteSkeleton } from "./RemoteSkeleton.js";
import { effectiveLoading, slotLoading, type DynamicSlotLoad } from "./loading.js";

export type RemoteSlotProps = RemoteProps & {
  /**
   * o que aparece enquanto o componente chega. Sem esta prop: o esqueleto que o próprio
   * componente publica (mfe.skeleton), do cache local do app — reserva o espaço, sem CLS.
   * `null` desliga.
   */
  loading?: ReactNode;
};

export type DynamicRemoteSlotProps = RemoteSlotProps & {
  /**
   * Modo deste uso. Sem `load`, vale o padrão do app (tela /config/components).
   *   streaming → a página sai antes e o componente chega em seguida;
   *   blocking  → a resposta espera o componente e sai completa (funciona sem JS).
   */
  load?: DynamicSlotLoad;
  /** nome deste local de uso (ex.: "checkout.resumo"): permite trocar o modo dele pela tela */
  place?: string;
};

/**
 * Componente remoto entregue no modo declarado neste uso (`load`) ou, sem ele, no padrão do app
 * (tela /config/components). Versão para apps SEM Cache Components:
 *   streaming → <Suspense>: a página sai antes e o componente chega em seguida;
 *   blocking  → sem <Suspense>: a resposta espera o componente e sai completa (funciona sem JS).
 * Apps com Cache Components usam o RemoteSlot de "@poc/remote-next/cached".
 */
export async function RemoteSlot({ loading, load, place, ...p }: DynamicRemoteSlotProps) {
  const settings = await registry.hostSettings();
  const { mode } = slotLoading(effectiveLoading(settings), { load, place }, undefined, settings.places);
  if (mode === "blocking") return <RemoteComponent {...p} />;
  return (
    <Suspense fallback={loading === undefined ? <RemoteSkeleton name={p.name} /> : loading}>
      <RemoteComponent {...p} />
    </Suspense>
  );
}
