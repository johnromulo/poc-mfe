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

export interface VersionConfig {
  components: Record<string, { policy: VersionPolicy; updatedAt: number }>;
  /** componentes que este host já renderizou (nome → primeira vez, epoch ms) */
  used: Record<string, number>;
}

export interface VersionStore {
  read(): Promise<VersionConfig>;
  setPolicy(name: string, policy: VersionPolicy): Promise<void>;
  markUsed(names: string[]): Promise<void>;
}

export const LATEST: VersionPolicy = Object.freeze({ mode: "latest" });

const emptyConfig = (): VersionConfig => ({ components: {}, used: {} });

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
    entry,
    version: entry.version,
    latest: record.latest,
    policy,
    divergent: entry.version !== record.latest,
    pinMissing,
  };
}
