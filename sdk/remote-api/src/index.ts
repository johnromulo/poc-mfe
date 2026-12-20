// @poc/remote-api — o que um componente remoto usa do motor de dentro do próprio código.
// Em runtime este módulo NUNCA vai no bundle do componente: é do "shared scope", e quem
// entrega a implementação é o app (servidor: o motor; browser: o remote-next). Este pacote
// existe para dar os tipos e falhar com uma mensagem clara se alguém usar fora de um app.
import type { ReactNode } from "react";

export type RemoteProps = {
  /** nome do componente no manifesto (literal: a publicação detecta e registra no `uses` de quem usa) */
  name: string;
  props?: Record<string, unknown>;
  /** o que aparece se o filho falhar, não estiver declarado ou formar ciclo */
  fallback?: ReactNode;
  /** app mobile: altura reservada enquanto o filho chega (na web o esqueleto vem do componente) */
  placeholderHeight?: number;
};

/**
 * Renderiza outro componente remoto dentro deste. A versão do filho é a que o APP escolheu
 * (tela de versões); o `uses` (detectado na publicação) só registra a faixa aceita. O filho não entra no bundle de quem
 * usa: é baixado uma vez e compartilhado com o resto da página.
 */
export function Remote(_: RemoteProps): ReactNode {
  throw new Error("[mfe] <Remote> é fornecido pelo app (shared scope); este componente rodou fora de um app com o motor");
}

/** Dados entregues pelo motor na prop `data`, por contrato (ex.: data["catalog.recommendations"]). */
export type RemoteData = Readonly<Record<string, unknown>>;

/** Lê um contrato da prop `data` com o tipo publicado pelo dono do dado. */
export function readData<T>(data: RemoteData | undefined, contract: string): T | undefined {
  return data?.[contract] as T | undefined;
}

/**
 * Pede ao app para ir a uma tela (ex.: "/checkout"). No app mobile o motor nativo mapeia o
 * caminho para a tela dele; na web os componentes usam links (<a href>) e não chamam isto.
 */
export function navigate(_href: string): void {
  throw new Error("[mfe] navigate() é fornecido pelo app (shared scope)");
}
