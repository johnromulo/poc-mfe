// Contrato do manifesto assinado (formato 2): é o que o registry publica e o motor consome.
// Cada componente guarda TODAS as versões já publicadas. Uma versão publicada é imutável:
// os arquivos dela têm hash no nome e nunca são sobrescritos, então publicar a 1.4.0 não
// muda nada para quem continua na 1.3.0.

export type HydrateMode = false | "visible" | "idle" | "eager";
export type RemoteKind = "island" | "client" | "rsc";

/** Arquivo público com SRI (o host confere o hash antes de executar). */
export interface Artifact {
  url: string;
  integrity: string;
  size: number;
}

/** Código RSC: executa só no servidor RSC do registry (o host faz POST e recebe Flight). */
export interface RscArtifact {
  url: string;
  size: number;
}

/** Uma versão publicada de um componente. */
export interface VersionEntry {
  version: string;
  kind: RemoteKind;
  hydrate: HydrateMode;
  /** epoch ms da primeira publicação desta versão */
  publishedAt: number;
  css?: Artifact;
  /** bundle SSR (island e client) */
  server?: Artifact;
  /** bundle do browser (island com hidratação e client) */
  client?: Artifact;
  rsc?: RscArtifact;
  /** componentes de cliente que um RSC renderiza (resolvidos pela versão escolhida no host) */
  clientRefs?: string[];
  /**
   * Regra (core/sdk) de outros componentes embutida no bundle desta versão, com a versão
   * de cada uma: componente e regra são versionados juntos (ex.: { "cart-summary": "1.3.0" }).
   */
  embeds?: Record<string, string>;
}

/**
 * Como mostrar o componente na tela de versões: props de exemplo (declaradas pelo time do
 * componente em `mfe.preview` no package.json) e a largura da moldura da prévia.
 */
export interface ComponentPreview {
  props: Record<string, unknown>;
  /** largura máxima da prévia em px (padrão: largura toda) */
  width?: number;
}

export interface ComponentRecord {
  /** maior versão publicada (semver) */
  latest: string;
  versions: Record<string, VersionEntry>;
  preview?: ComponentPreview;
}

export interface Manifest {
  schema: 2;
  registry: string;
  issuedAt: number;
  expiresAt: number;
  /** módulos do shared scope e a faixa de versão que os bundles esperam */
  shared: Record<string, string>;
  components: Record<string, ComponentRecord>;
}

/** Como o manifesto trafega: payload JSON + assinatura Ed25519 dele. */
export interface SignedManifest {
  payload: string;
  signature: string;
}

export const COMPONENT_NAME_RE = /^[a-z0-9-]+$/;
export const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/** Compara duas versões semver (x.y.z[-pre]). Negativo se a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION_RE.exec(a);
  const pb = VERSION_RE.exec(b);
  if (!pa || !pb) throw new Error(`versão inválida: ${!pa ? a : b}`);
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d) return d;
  }
  // 1.0.0-beta < 1.0.0
  if (pa[4] === pb[4]) return 0;
  if (!pa[4]) return 1;
  if (!pb[4]) return -1;
  return pa[4] < pb[4] ? -1 : 1;
}

/** Versões da mais nova para a mais antiga. */
export const sortVersionsDesc = (versions: string[]) => [...versions].sort((a, b) => compareVersions(b, a));

/** Maior versão estável; se só houver pré-releases, a maior delas. */
export function latestOf(versions: string[]): string {
  const sorted = sortVersionsDesc(versions);
  const stable = sorted.find((v) => !VERSION_RE.exec(v)![4]);
  const latest = stable ?? sorted[0];
  if (!latest) throw new Error("componente sem versões publicadas");
  return latest;
}
