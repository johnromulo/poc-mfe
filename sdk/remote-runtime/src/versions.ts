// Escolha de versão por micro front-end.
// Cada host guarda, para cada componente, uma política:
//   - "latest": sempre a maior versão publicada (versão nova entra sozinha, sem deploy);
//   - "pinned": uma versão exata, até alguém trocar na tela de configuração.
// O armazenamento é plugável (VersionStore). O padrão é um arquivo JSON local; com várias
// instâncias do mesmo host, troque por um store compartilhado (Redis, banco, KV...).
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { COMPONENT_NAME_RE, VERSION_RE, type ComponentRecord, type VersionEntry } from "./manifest.js";

export type VersionPolicy = { mode: "latest" } | { mode: "pinned"; version: string };

/**
 * Como o app entrega os componentes remotos na página:
 *   streaming — casca da página primeiro, componente em seguida (precisa de JS para encaixar)
 *   cache     — cache sob demanda (ISR): HTML completo vindo do cache, revalida sozinho
 *               (exige Cache Components no app)
 *   blocking  — espera o componente a cada requisição e manda a página completa
 *               (só em app sem Cache Components)
 */
export type LoadingMode = "streaming" | "cache" | "blocking";
export const LOADING_MODES: readonly LoadingMode[] = ["streaming", "cache", "blocking"];

/** Perfis de cacheLife aceitos no modo cache (abaixo de minutos o Next tira da casca estática). */
export type CacheProfile = "minutes" | "hours" | "days";
export const CACHE_PROFILES: readonly CacheProfile[] = ["minutes", "hours", "days"];

/** Modo escolhido na tela para UM local de uso (o `place` de um <RemoteSlot>). */
export interface PlaceSetting {
  load: LoadingMode;
  revalidate?: CacheProfile;
  updatedAt?: number;
}

/** Nome de um local de uso: letras minúsculas, números e . _ / - (ex.: "home.vitrine-treino"). */
export const PLACE_RE = /^[a-z0-9][a-z0-9._/-]{0,80}$/;

export interface HostSettings {
  /** padrão do app (usos sem escolha na tela nem `load` no código) */
  loading?: LoadingMode;
  cacheLife?: CacheProfile;
  /** escolha por local de uso, feita na tela (ganha do `load` do código) */
  places?: Record<string, PlaceSetting>;
  updatedAt?: number;
}

export interface VersionConfig {
  components: Record<string, { policy: VersionPolicy; updatedAt: number }>;
  /** configurações do app (ex.: modo de carregamento) */
  settings: HostSettings;
  /** componentes que este host já renderizou (nome → primeira vez, epoch ms) */
  used: Record<string, number>;
}

export interface VersionStore {
  read(): Promise<VersionConfig>;
  setPolicy(name: string, policy: VersionPolicy): Promise<void>;
  setSettings(settings: HostSettings): Promise<void>;
  markUsed(names: string[]): Promise<void>;
}

export const LATEST: VersionPolicy = Object.freeze({ mode: "latest" });

const emptyConfig = (): VersionConfig => ({ components: {}, settings: {}, used: {} });

export function assertSettings(s: HostSettings) {
  if (s.loading !== undefined && !LOADING_MODES.includes(s.loading)) throw new Error(`modo de carregamento inválido: ${s.loading}`);
  if (s.cacheLife !== undefined && !CACHE_PROFILES.includes(s.cacheLife)) throw new Error(`perfil de cache inválido: ${s.cacheLife}`);
  for (const [place, p] of Object.entries(s.places ?? {})) {
    if (!PLACE_RE.test(place)) throw new Error(`nome de local inválido: ${place}`);
    if (!LOADING_MODES.includes(p.load)) throw new Error(`modo inválido em ${place}: ${p.load}`);
    if (p.revalidate !== undefined && !CACHE_PROFILES.includes(p.revalidate)) throw new Error(`perfil de cache inválido em ${place}: ${p.revalidate}`);
  }
}

export function assertPolicy(name: string, policy: VersionPolicy) {
  if (!COMPONENT_NAME_RE.test(name)) throw new Error(`nome de componente inválido: ${name}`);
  if (policy.mode === "pinned" && !VERSION_RE.test(policy.version)) throw new Error(`versão inválida: ${policy.version}`);
  if (policy.mode !== "latest" && policy.mode !== "pinned") throw new Error("política inválida");
}

function normalize(raw: unknown): VersionConfig {
  const cfg = emptyConfig();
  if (!raw || typeof raw !== "object") return cfg;
  const r = raw as Partial<VersionConfig>;
  for (const [name, c] of Object.entries(r.components ?? {})) {
    try {
      assertPolicy(name, c.policy);
      cfg.components[name] = { policy: c.policy, updatedAt: Number(c.updatedAt) || 0 };
    } catch {
      // entrada inválida no arquivo: ignorada (o componente volta para "latest")
    }
  }
  try {
    const s = (r.settings ?? {}) as HostSettings;
    assertSettings(s);
    cfg.settings = {
      loading: s.loading,
      cacheLife: s.cacheLife,
      ...(s.places && Object.keys(s.places).length ? { places: s.places } : {}),
      updatedAt: Number(s.updatedAt) || undefined,
    };
  } catch {
    // configuração inválida no arquivo: volta ao padrão do app
  }
  for (const [name, t] of Object.entries(r.used ?? {})) {
    if (COMPONENT_NAME_RE.test(name)) cfg.used[name] = Number(t) || 0;
  }
  return cfg;
}

/** Store em memória (testes, ou hosts que não precisam guardar a escolha). */
export function createMemoryVersionStore(initial?: VersionConfig): VersionStore {
  let cfg = normalize(initial);
  return {
    async read() {
      return cfg;
    },
    async setPolicy(name, policy) {
      assertPolicy(name, policy);
      cfg = { ...cfg, components: { ...cfg.components, [name]: { policy, updatedAt: Date.now() } } };
    },
    async setSettings(settings) {
      assertSettings(settings);
      cfg = { ...cfg, settings: { ...cfg.settings, ...settings, updatedAt: Date.now() } };
    },
    async markUsed(names) {
      const used = { ...cfg.used };
      for (const n of names) used[n] ??= Date.now();
      cfg = { ...cfg, used };
    },
  };
}

/**
 * Store em arquivo JSON. Lê a cada chamada, mas só faz parse quando o arquivo mudou (mtime);
 * grava de forma atômica (arquivo temporário + rename) e uma escrita por vez.
 */
export function createFileVersionStore(file: string): VersionStore {
  let cache: { mtimeMs: number; size: number; data: VersionConfig } | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function read(): Promise<VersionConfig> {
    try {
      const st = await stat(file);
      if (cache && cache.mtimeMs === st.mtimeMs && cache.size === st.size) return cache.data;
      const data = normalize(JSON.parse(await readFile(file, "utf8")));
      cache = { mtimeMs: st.mtimeMs, size: st.size, data };
      return data;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return emptyConfig();
      throw e;
    }
  }

  function update(change: (cfg: VersionConfig) => boolean): Promise<void> {
    const run = queue.catch(() => {}).then(async () => {
      const cfg = structuredClone(await read());
      if (!change(cfg)) return;
      await mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(cfg, null, 2) + "\n");
      await rename(tmp, file);
      cache = null;
    });
    queue = run;
    return run;
  }

  return {
    read,
    setPolicy(name, policy) {
      assertPolicy(name, policy);
      return update((cfg) => {
        cfg.components[name] = { policy, updatedAt: Date.now() };
        return true;
      });
    },
    setSettings(settings) {
      assertSettings(settings);
      return update((cfg) => {
        cfg.settings = { ...cfg.settings, ...settings, updatedAt: Date.now() };
        return true;
      });
    },
    markUsed(names) {
      return update((cfg) => {
        const missing = names.filter((n) => !(n in cfg.used));
        for (const n of missing) cfg.used[n] = Date.now();
        return missing.length > 0;
      });
    },
  };
}

/** Resultado de aplicar a política do host a um componente do manifesto. */
export interface Resolution {
  name: string;
  /** time dono do componente */
  owner?: string;
  entry: VersionEntry;
  /** versão que o host está usando */
  version: string;
  latest: string;
  policy: VersionPolicy;
  /** fixado numa versão anterior à mais recente */
  divergent: boolean;
  /** a versão fixada não existe no manifesto → caiu para a mais recente */
  pinMissing: boolean;
}

export function resolveVersion(name: string, record: ComponentRecord, policy: VersionPolicy): Resolution {
  const pinned = policy.mode === "pinned" ? record.versions[policy.version] : undefined;
  const pinMissing = policy.mode === "pinned" && !pinned;
  const entry = pinned ?? record.versions[record.latest];
  if (!entry) throw new Error(`${name}: manifesto sem a versão ${record.latest}`);
  return {
    name,
    ...(record.owner ? { owner: record.owner } : {}),
    entry,
    version: entry.version,
    latest: record.latest,
    policy,
    divergent: entry.version !== record.latest,
    pinMissing,
  };
}
