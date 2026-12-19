import { Suspense, type ReactNode } from "react";
import { RemoteComponent, type RemoteProps } from "./RemoteComponent.js";
import { registry } from "./registry.js";
import { effectiveLoading } from "./loading.js";

export type RemoteSlotProps = RemoteProps & {
  /** o que aparece enquanto o componente chega (só no modo streaming) */
  loading?: ReactNode;
};

/**
 * Componente remoto entregue no modo de carregamento escolhido para este app (tela
 * /config/components). Versão para apps SEM Cache Components:
 *   streaming → <Suspense>: a página sai antes e o componente chega em seguida;
 *   blocking  → sem <Suspense>: a resposta espera o componente e sai completa (funciona sem JS).
 * Apps com Cache Components usam o RemoteSlot de "@poc/remote-next/cached".
 */
export async function RemoteSlot({ loading = null, ...p }: RemoteSlotProps) {
  const { mode } = effectiveLoading(await registry.hostSettings());
  if (mode === "blocking") return <RemoteComponent {...p} />;
  return (
    <Suspense fallback={loading}>
      <RemoteComponent {...p} />
    </Suspense>
  );
}
