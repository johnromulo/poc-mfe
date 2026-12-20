// Motor de componentes remotos do app MOBILE. Mesmo contrato da web (manifesto global assinado pelo
// hub, artefatos imutáveis com SRI), com o artefato `native` de cada versão:
//   1. lê o último manifesto verificado do disco (abre na hora, inclusive offline)
//   2. busca o manifesto no hub (ETag), confere a assinatura Ed25519 e a validade
//   3. resolve a versão de cada componente: a fixada no app ou a mais nova com bundle nativo
//   4. baixa o bundle (ou usa o do cache), confere o SRI e executa com o shared scope do app
//   5. a cada verificação, se um componente em uso mudou de versão, avisa a tela (OTA ao vivo)
import type { ComponentType } from "react";
import { compareVersions, type ComponentPreview, type Manifest, type ScreenInfo, type SignedManifest, type VersionEntry } from "@poc/remote-runtime/manifest";
import { ed25519KeyFromSpki, matchesIntegrity, verifySignature } from "./crypto.js";

/** Onde o motor guarda manifesto, versões fixadas e bundles (o app fornece: expo-file-system). */
export interface NativeStorage {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
}

export type NativeRuntimeOptions = {
  /** URL do hub (o app só fala com ele) */
  hubUrl: string;
  /** chave pública do hub: SPKI DER em base64 (a mesma REMOTE_REGISTRY_PUBLIC_KEY dos apps web) */
  hubPublicKey: string;
  storage: NativeStorage;
  /** shared scope: módulos que o app entrega aos bundles (react, react-native, @poc/ui-native...) */
  shared: Record<string, unknown>;
  /** intervalo de verificação de versões novas no hub (padrão: 10 s) */
  pollMs?: number;
  fetchImpl?: typeof fetch;
};

export type ResolvedRemote = {
  name: string;
  version: string;
  entry: VersionEntry;
  /** time dono do componente */
  owner?: string;
  /** versão fixada pelo app (null = segue a mais nova) */
  pinned: string | null;
};

export type LoadedRemote = {
  name: string;
  version: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Component: ComponentType<any>;
  /** veio do cache local (sem rede) */
  fromCache: boolean;
  ms: number;
};

export type Update = { name: string; from: string | null; to: string | null };

/** Um lugar do app onde o componente aparece (tela + caminho de <Remote> até ele, ou um lugar do host). */
export type Usage = { where: string; path?: string; chain: string[] };

export type RuntimeEvent =
  | { type: "manifest"; source: "cache" | "hub"; updates: Update[] }
  | { type: "loaded"; remote: Omit<LoadedRemote, "Component"> }
  | { type: "error"; message: string }
  | { type: "xray"; on: boolean }
  | { type: "usage"; name: string; where: string };

const KEY_PINS = "pins.json";

export class NativeRemoteRuntime {
  manifest: Manifest | null = null;
  /** muda a cada evento: a tela usa como snapshot (useSyncExternalStore) */
  revision = 0;
  xray = false;
  lastCheck: number | null = null;
  lastError: string | null = null;
  /** últimas atualizações OTA (nome → quando chegou), para a tela destacar */
  readonly arrivedAt = new Map<string, number>();

  private readonly key: Uint8Array;
  /**
   * Manifesto guardado POR HUB: trocar o hub do app (outro ambiente, outro IP) não reaproveita o
   * manifesto do anterior — as URLs dele apontariam para o hub antigo e a proteção contra rollback
   * ignoraria o hub novo.
   */
  private readonly manifestKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly modules = new Map<string, Promise<LoadedRemote>>();
  private readonly listeners = new Set<(e: RuntimeEvent) => void>();
  private pins: Record<string, string> = {};
  /** onde o PRÓPRIO app renderiza componentes fora das telas (registrado pelo <Remote> ao montar) */
  private readonly hostUsages = new Map<string, Set<string>>();
  private etag: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly opts: NativeRuntimeOptions) {
    this.key = ed25519KeyFromSpki(opts.hubPublicKey);
    this.manifestKey = `manifest-${opts.hubUrl.replace(/^https?:\/\//, "").replace(/[^A-Za-z0-9]+/g, "_")}.json`;
    this.fetchImpl = opts.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  }

  // ------------------------------------------------------------ ciclo de vida

  async start(): Promise<void> {
    const [stored, pins] = await Promise.all([this.opts.storage.read(this.manifestKey), this.opts.storage.read(KEY_PINS)]);
    if (pins) this.pins = JSON.parse(pins) as Record<string, string>;
    if (stored) {
      try {
        this.accept(this.parseSigned(stored), "cache");
      } catch {
        // manifesto do disco inválido/expirado: espera o hub
      }
    }
    await this.refresh();
    this.timer ??= setInterval(() => void this.refresh(), this.opts.pollMs ?? 10_000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Esquece o que está em memória (depois de apagar o cache local) e busca tudo do hub de novo. */
  async reset(): Promise<void> {
    this.manifest = null;
    this.etag = null;
    this.modules.clear();
    this.arrivedAt.clear();
    this.emit({ type: "manifest", source: "cache", updates: [] });
    await this.refresh();
  }

  subscribe = (listener: (e: RuntimeEvent) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getRevision = (): number => this.revision;

  setXray(on: boolean): void {
    this.xray = on;
    this.emit({ type: "xray", on });
  }

  // ------------------------------------------------------------ manifesto (OTA)

  /** Busca o manifesto no hub. Devolve as atualizações (componentes que mudaram de versão). */
  async refresh(): Promise<Update[]> {
    try {
      const res = await this.fetchImpl(`${this.opts.hubUrl}/manifest.json`, {
        headers: this.etag ? { "if-none-match": this.etag } : {},
      });
      this.lastCheck = Date.now();
      if (res.status === 304) return [];
      if (!res.ok) throw new Error(`hub respondeu HTTP ${res.status}`);
      const text = await res.text();
      const manifest = this.parseSigned(text);
      this.etag = res.headers.get("etag");
      if (this.manifest && manifest.issuedAt <= this.manifest.issuedAt) return [];
      await this.opts.storage.write(this.manifestKey, text);
      this.lastError = null;
      return this.accept(manifest, "hub");
    } catch (e) {
      this.lastError = (e as Error).message;
      this.emit({ type: "error", message: this.lastError });
      return [];
    }
  }

  private parseSigned(text: string): Manifest {
    const { payload, signature } = JSON.parse(text) as SignedManifest;
    if (!verifySignature(this.key, payload, signature)) throw new Error("assinatura do manifesto do hub inválida");
    const m = JSON.parse(payload) as Manifest;
    if (m.expiresAt < Date.now()) throw new Error("manifesto do hub expirado");
    return m;
  }

  private accept(m: Manifest, source: "cache" | "hub"): Update[] {
    const before = this.manifest ? this.versionsNow() : {};
    this.manifest = m;
    const after = this.versionsNow();
    const updates = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((n) => before[n] !== after[n])
      .map((n) => ({ name: n, from: before[n] ?? null, to: after[n] ?? null }));
    if (source === "hub" && Object.keys(before).length) {
      for (const u of updates) this.arrivedAt.set(u.name, Date.now());
    }
    this.emit({ type: "manifest", source, updates });
    return updates;
  }

  private versionsNow(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const name of Object.keys(this.manifest?.components ?? {})) {
      const r = this.resolve(name);
      if (r) out[name] = r.version;
    }
    return out;
  }

  // ------------------------------------------------------------ versões

  /** Versões com bundle nativo, da mais nova para a mais antiga. */
  nativeVersions(name: string): string[] {
    const versions = this.manifest?.components[name]?.versions ?? {};
    return Object.values(versions)
      .filter((e) => e.native)
      .map((e) => e.version)
      .sort((a, b) => compareVersions(b, a));
  }

  /** TODAS as versões publicadas (mais nova primeiro), marcando as que têm bundle nativo. */
  allVersions(name: string): Array<{ version: string; native: boolean; backfill: boolean; publishedAt: number; size: number }> {
    const versions = this.manifest?.components[name]?.versions ?? {};
    return Object.values(versions)
      .map((e) => ({ version: e.version, native: Boolean(e.native), backfill: Boolean(e.nativeBackfill), publishedAt: e.publishedAt, size: e.native?.size ?? 0 }))
      .sort((a, b) => compareVersions(b.version, a.version));
  }

  /** Componentes do manifesto que têm versão para o app mobile. */
  nativeComponents(): string[] {
    return Object.keys(this.manifest?.components ?? {}).filter((n) => this.nativeVersions(n).length);
  }

  /**
   * Telas que os times publicaram para o app (mfe.screen), na versão que o app usa, em ordem. O app
   * monta a navegação com elas: tela nova de um time aparece sem publicar o app na loja.
   */
  screens(): Array<ScreenInfo & { name: string; owner?: string; version: string }> {
    return this.nativeComponents()
      .map((n) => this.resolve(n))
      .filter((r): r is ResolvedRemote => Boolean(r?.entry.screen))
      .map((r) => ({ ...r.entry.screen!, name: r.name, owner: r.owner, version: r.version }))
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));
  }

  /**
   * Onde o componente aparece no app, com as versões que o app usa: em cada tela (seguindo o `uses`
   * de cada versão — detectado na publicação) e nos lugares do próprio app (registrados pelo <Remote>
   * ao montar, ex.: cabeçalho). Ninguém mapeia à mão.
   * `chain` é o caminho da tela até ele (ex.: home-screen › recommendations › product-card).
   */
  usagesOf(name: string): Usage[] {
    const out: Usage[] = [...(this.hostUsages.get(name) ?? [])].map((where) => ({ where, chain: [name] }));
    for (const screen of this.screens()) {
      const walk = (current: string, chain: string[]) => {
        if (current === name) {
          out.push({ where: screen.title, path: screen.path, chain });
          return;
        }
        for (const child of Object.keys(this.resolve(current)?.entry.uses ?? {})) {
          if (!chain.includes(child)) walk(child, [...chain, child]);
        }
      };
      walk(screen.name, [screen.name]);
    }
    return out;
  }

  /** O <Remote> do app (fora de outro componente e fora das telas) avisa onde foi montado. */
  noteHostUsage(name: string, where: string): void {
    const set = this.hostUsages.get(name) ?? new Set<string>();
    if (set.has(where)) return;
    set.add(where);
    this.hostUsages.set(name, set);
    this.emit({ type: "usage", name, where });
  }

  resolve(name: string): ResolvedRemote | null {
    const record = this.manifest?.components[name];
    if (!record) return null;
    const available = this.nativeVersions(name);
    const pinned = this.pins[name] ?? null;
    const stable = available.find((v) => !v.includes("-"));
    const version = pinned && available.includes(pinned) ? pinned : (stable ?? available[0]);
    if (!version) return null;
    return { name, version, entry: record.versions[version]!, owner: record.owner, pinned: pinned && available.includes(pinned) ? pinned : null };
  }

  /** Uma versão exata (prévia na tela de versões): não muda o que o app usa. */
  resolveAt(name: string, version: string): ResolvedRemote | null {
    const record = this.manifest?.components[name];
    const entry = record?.versions[version];
    if (!record || !entry?.native) return null;
    return { name, version, entry, owner: record.owner, pinned: this.pins[name] ?? null };
  }

  /** Props de exemplo que o time declarou para a prévia (mfe.preview) e a largura da moldura. */
  previewOf(name: string): ComponentPreview | undefined {
    return this.manifest?.components[name]?.preview;
  }

  /** Fixa a versão de um componente neste app (null = volta a seguir a mais nova). */
  async setPin(name: string, version: string | null): Promise<void> {
    const before = this.resolve(name)?.version ?? null;
    if (version) this.pins[name] = version;
    else delete this.pins[name];
    await this.opts.storage.write(KEY_PINS, JSON.stringify(this.pins));
    const to = this.resolve(name)?.version ?? null;
    if (to !== before) this.arrivedAt.set(name, Date.now());
    this.emit({ type: "manifest", source: "cache", updates: to !== before ? [{ name, from: before, to }] : [] });
  }

  // ------------------------------------------------------------ código

  /** Carrega a versão em uso (ou `version`, para a prévia). Cada versão é baixada uma vez. */
  load(name: string, version?: string): Promise<LoadedRemote> {
    const r = version ? this.resolveAt(name, version) : this.resolve(name);
    if (!r) return Promise.reject(new Error(`${name} não tem versão para o app mobile no hub`));
    const id = `${name}@${r.version}`;
    let p = this.modules.get(id);
    if (!p) {
      p = this.loadVersion(r);
      this.modules.set(id, p);
      p.catch(() => this.modules.delete(id));
    }
    return p;
  }

  private async loadVersion(r: ResolvedRemote): Promise<LoadedRemote> {
    const t0 = Date.now();
    const art = r.entry.native!;
    const cacheKey = `bundles/${r.name}@${r.version}-${art.integrity.slice(7, 23).replace(/[^A-Za-z0-9]/g, "_")}.js`;
    let code = await this.opts.storage.read(cacheKey);
    let fromCache = true;
    // o cache também é conferido: arquivo alterado no aparelho não executa
    if (!code || !matchesIntegrity(code, art.integrity)) {
      fromCache = false;
      const res = await this.fetchImpl(art.url);
      if (!res.ok) throw new Error(`${r.name}@${r.version}: HTTP ${res.status} ao baixar o bundle`);
      code = await res.text();
      if (!matchesIntegrity(code, art.integrity)) throw new Error(`${r.name}@${r.version}: SRI não confere (bundle alterado no caminho)`);
      await this.opts.storage.write(cacheKey, code);
    }
    const Component = this.evaluate(r, code);
    const loaded = { name: r.name, version: r.version, Component, fromCache, ms: Date.now() - t0 };
    this.emit({ type: "loaded", remote: { name: r.name, version: r.version, fromCache, ms: loaded.ms } });
    return loaded;
  }

  /** CommonJS com o shared scope do app: o bundle só enxerga os módulos que o app entrega. */
  private evaluate(r: ResolvedRemote, code: string): LoadedRemote["Component"] {
    const shared = this.opts.shared;
    const require = (id: string) => {
      if (Object.prototype.hasOwnProperty.call(shared, id)) return shared[id];
      throw new Error(`[mfe] ${r.name}@${r.version} pediu "${id}", que não está no shared scope do app`);
    };
    const module = { exports: {} as Record<string, unknown> };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const factory = new Function("module", "exports", "require", `${code}\n//# sourceURL=mfe:///${r.name}@${r.version}.native.js`);
    factory(module, module.exports, require);
    const Component = (module.exports.default ?? module.exports) as LoadedRemote["Component"];
    if (typeof Component !== "function") throw new Error(`${r.name}@${r.version}: o bundle nativo não exporta um componente`);
    return Component;
  }

  // ------------------------------------------------------------ dados (contratos entre times)

  /** Dados que a versão do componente declarou em `requires`, buscados no loader do time dono (via hub). */
  async dataFor(name: string, props: Record<string, unknown>, version?: string): Promise<Record<string, unknown> | undefined> {
    const r = version ? this.resolveAt(name, version) : this.resolve(name);
    const requires = Object.entries(r?.entry.requires ?? {});
    if (!requires.length || !this.manifest) return undefined;
    const out: Record<string, unknown> = {};
    await Promise.all(
      requires.map(async ([contract, req]) => {
        const loader = this.providerOf(contract, req.version);
        if (!loader) throw new Error(`ninguém oferece ${contract}@${req.version}`);
        const params = Object.fromEntries((req.params ?? []).filter((k) => k in props).map((k) => [k, props[k]]));
        const res = await this.fetchImpl(loader, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(params),
        });
        if (!res.ok) throw new Error(`${contract}: HTTP ${res.status}`);
        out[contract] = await res.json();
      }),
    );
    return out;
  }

  /** URL do loader: a versão mais nova que oferece o contrato (o dado roda no servidor do time dono). */
  private providerOf(contract: string, version: number): string | null {
    for (const record of Object.values(this.manifest?.components ?? {})) {
      const versions = Object.values(record.versions).sort((a, b) => compareVersions(b.version, a.version));
      const hit = versions.find((e) => e.provides?.[contract]?.version === version);
      if (hit) return hit.provides![contract]!.url;
    }
    return null;
  }

  private emit(e: RuntimeEvent) {
    this.revision++;
    this.listeners.forEach((l) => l(e));
  }
}
