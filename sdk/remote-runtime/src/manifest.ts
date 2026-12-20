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
  /**
   * Esqueleto de carregamento que o próprio componente publica (JSON `{ html }`, com SRI): o app
   * guarda uma cópia local e mostra no lugar do componente enquanto ele chega (reserva o espaço,
   * sem CLS). Gerado na publicação a partir de `mfe.skeleton`.
   */
  skeleton?: Artifact;
  /**
   * Bundle do app MOBILE (React Native/Expo): CommonJS com a view `.native` do componente e as
   * mesmas camadas contracts/core/sdk da web. O app confere o SRI antes de executar (OTA por
   * componente, sem publicar o app na loja). Só existe se o componente tem `index.native`.
   */
  native?: Artifact;
  /**
   * O bundle nativo foi ACRESCENTADO depois (backfill): a versão é anterior ao app mobile e ganhou o
   * bundle gerado do primeiro código nativo do componente. O que a web recebe desta versão não mudou.
   */
  nativeBackfill?: boolean;
  /**
   * Tela do app mobile que esta versão entrega (mfe.screen): o app monta a navegação com as telas
   * do manifesto — cada time é dono das telas dele, como as zonas da web.
   */
  screen?: ScreenInfo;
  /** componentes de cliente que um RSC renderiza (resolvidos pela versão escolhida no host) */
  clientRefs?: string[];
  /**
   * Regra (core/sdk) de outros componentes embutida no bundle desta versão, com a versão
   * de cada uma: componente e regra são versionados juntos (ex.: { "cart-summary": "1.3.0" }).
   */
  embeds?: Record<string, string>;
  /** componentes remotos que esta versão renderiza dentro dela (nome → faixa aceita, ex.: "^2") */
  uses?: Record<string, string>;
  /** dados de outros times que esta versão consome (o motor busca e entrega na prop `data`) */
  requires?: Record<string, DataRequirement>;
  /** dados que esta versão oferece (o time dono do dado roda o loader no servidor dele) */
  provides?: Record<string, DataProvider>;
  /** eventos de página que esta versão dispara e escuta (cada evento tem um time dono) */
  events?: { emits?: string[]; listens?: string[] };
}

/** Tela do app mobile: caminho (o mesmo da web, ex.: "/checkout"), título da aba e ordem. */
export interface ScreenInfo {
  path: string;
  title: string;
  order?: number;
}

/** Pedido de dado: contrato na versão `version` (major), com params tirados das props do componente. */
export interface DataRequirement {
  version: number;
  params?: string[];
}

/** Loader publicado pelo dono do dado: executa no servidor do registry (com os segredos do dono). */
export interface DataProvider {
  version: number;
  url: string;
  size: number;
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
  /** time dono do componente (só ele publica versões com este nome) */
  owner?: string;
  /** maior versão publicada (semver) */
  latest: string;
  versions: Record<string, VersionEntry>;
  preview?: ComponentPreview;
}

export interface Manifest {
  schema: 2;
  registry: string;
  /** manifesto de UM time (no ambiente dele); ausente no manifesto global do hub */
  team?: string;
  issuedAt: number;
  expiresAt: number;
  /** módulos do shared scope e a faixa de versão que os bundles esperam */
  shared: Record<string, string>;
  /** times que publicam no registry e o que é de cada um (prefixos de contrato e eventos) */
  teams?: Record<string, TeamInfo>;
  components: Record<string, ComponentRecord>;
}

/** Como o manifesto trafega: payload JSON + assinatura Ed25519 dele. */
export interface TeamInfo {
  description?: string;
  /** prefixos de contrato de dados que só este time pode oferecer (ex.: "catalog") */
  contracts: string[];
  /** eventos de página que este time define (ex.: "cart.change") */
  events: string[];
}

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

/**
 * A versão atende a faixa? Aceita "*", "2", "2.1", "2.1.0", "^2.1.0", "~2.1.0" e ">=2.1.0".
 * (Subconjunto do semver suficiente para as declarações `uses`.)
 */
export function satisfies(version: string, range: string): boolean {
  const r = range.trim();
  if (r === "*" || r === "" || r === "x") return true;
  const v = VERSION_RE.exec(version);
  if (!v) return false;
  const [maj, min, pat] = [Number(v[1]), Number(v[2]), Number(v[3])];
  const m = /^(\^|~|>=)?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(r);
  if (!m) throw new Error(`faixa de versão inválida: ${range}`);
  const op = m[1] ?? "";
  const [rMaj, rMin, rPat] = [Number(m[2]), m[3] === undefined ? undefined : Number(m[3]), m[4] === undefined ? undefined : Number(m[4])];
  const base = `${rMaj}.${rMin ?? 0}.${rPat ?? 0}`;
  if (op === ">=") return compareVersions(version, base) >= 0;
  if (op === "^") return maj === rMaj && compareVersions(version, base) >= 0;
  if (op === "~") return maj === rMaj && min === (rMin ?? min) && compareVersions(version, base) >= 0;
  // sem operador: "2" = 2.x.x, "2.1" = 2.1.x, "2.1.0" = exata
  return maj === rMaj && (rMin === undefined || min === rMin) && (rPat === undefined || pat === rPat);
}

/**
 * Primeiro ciclo do grafo (nome → nomes que ele usa), como caminho fechado ["a", "b", "a"];
 * null se o grafo é acíclico.
 */
export function findCycle(edges: Record<string, readonly string[]>): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  const path: string[] = [];
  const visit = (n: string): string[] | null => {
    if (state.get(n) === "done") return null;
    if (state.get(n) === "visiting") return [...path.slice(path.indexOf(n)), n];
    state.set(n, "visiting");
    path.push(n);
    for (const next of edges[n] ?? []) {
      const c = visit(next);
      if (c) return c;
    }
    path.pop();
    state.set(n, "done");
    return null;
  };
  for (const n of Object.keys(edges)) {
    const c = visit(n);
    if (c) return c;
  }
  return null;
}

