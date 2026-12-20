import { Suspense } from "react";
import { connection } from "next/server";
import type { Inventory, InventoryItem } from "@poc/remote-runtime/server";
import { registry } from "../registry.js";
import { getAccess } from "./access.js";
import { logout, saveLoading, savePlaceLoading, savePolicy } from "./actions.js";
import { availableModes, effectiveLoading, placeModes, rendering, slotLoading, slotUsages, type EffectiveLoading, type SlotSource, type SlotUsage } from "../loading.js";
import type { HostSettings, LoadingMode } from "@poc/remote-runtime/server";
import { LoginForm } from "./LoginForm.js";
import { VersionPreview } from "./VersionPreview.js";
import { renderRemote } from "../RemoteComponent.js";
import { versionsCss } from "./styles.js";

// Tela de versões que o motor injeta em cada micro front-end. O app só cria a rota:
//   app/config/components/page.tsx
//     import { createVersionsPage } from "@poc/remote-next/versions";
//     export default createVersionsPage({ host: "shell-home" });
//     export { versionsMetadata as metadata } from "@poc/remote-next/versions";

export type VersionsPageOptions = {
  /** nome do micro front-end, mostrado no topo da tela */
  host: string;
};

export const versionsMetadata = {
  title: "Versões dos componentes",
  robots: { index: false, follow: false },
};

const time = (t: number) =>
  new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const KIND_LABEL = { island: "island", client: "client", rsc: "rsc" } as const;

export function createVersionsPage({ host }: VersionsPageOptions) {
  return function RemoteVersionsPage() {
    return (
      <>
        <style href="remote-versions" precedence="default">
          {versionsCss}
        </style>
        <main className="rv" id="versoes">
          <p className="rv-eyebrow">
            motor de componentes · <b>{host}</b>
          </p>
          <h1>Versões dos componentes</h1>
          <p className="rv-lede">
            Cada micro front-end escolhe a versão de cada componente remoto. Versões publicadas nunca são sobrescritas, então
            trocar aqui vale na hora, sem deploy.
          </p>
          <Suspense fallback={<Skeleton />}>
            <Screen />
          </Suspense>
        </main>
      </>
    );
  };
}

function Skeleton() {
  return (
    <div className="rv-skeleton" aria-hidden="true">
      <div />
      <div />
      <div />
    </div>
  );
}

async function Screen() {
  await connection(); // depende do cookie de acesso e do manifesto atual: sempre por request
  const access = await getAccess();

  if (access === "disabled") {
    return (
      <section className="rv-panel">
        <h2>Tela desligada</h2>
        <p>
          Em produção esta tela só funciona com um token de administração. Defina <code>REMOTE_ADMIN_TOKEN</code> no ambiente
          deste micro front-end.
        </p>
      </section>
    );
  }
  if (access === "login") {
    return (
      <section className="rv-panel">
        <h2>Entrar</h2>
        <p>Trocar a versão de um componente muda o que todos os usuários deste micro front-end veem.</p>
        <LoginForm />
      </section>
    );
  }

  let inventory: Inventory;
  try {
    inventory = await registry.inventory();
  } catch (e) {
    return (
      <section className="rv-panel" role="alert">
        <h2>Registry indisponível</h2>
        <p>Não foi possível ler o manifesto assinado: {(e as Error).message}</p>
      </section>
    );
  }

  const used = inventory.components.filter((c) => c.used);
  // quem renderiza quem (uses de cada versão em uso — detectado na publicação): mostra também onde o
  // componente aparece DENTRO de outro, como a aba Versões do app mobile
  const graph: Graph = Object.fromEntries(inventory.components.map((c) => [c.name, c.uses.map((u) => u.name)]));
  const settings = await registry.hostSettings();
  const others = inventory.components.filter((c) => !c.used);
  const behind = used.filter((c) => c.divergent || c.pinMissing);
  const live = used.filter((c) => c.policy.mode === "latest");

  return (
    <>
      <dl className="rv-facts">
        <div>
          <dt>em uso aqui</dt>
          <dd>{used.length}</dd>
        </div>
        <div>
          <dt>sempre a mais recente</dt>
          <dd>{live.length}</dd>
        </div>
        <div>
          <dt>atrás da mais recente</dt>
          <dd className={behind.length ? "is-warn" : undefined}>{behind.length}</dd>
        </div>
        <div>
          <dt>manifesto assinado</dt>
          <dd>{time(inventory.issuedAt)}</dd>
        </div>
        <div>
          <dt>registry</dt>
          <dd>{new URL(inventory.registry).host}</dd>
        </div>
      </dl>

      {behind.length ? (
        <p className="rv-alert" role="status">
          {behind.length === 1
            ? `${behind[0]!.name} está numa versão anterior à mais recente.`
            : `${behind.length} componentes estão numa versão anterior à mais recente.`}
        </p>
      ) : null}

      <LoadingSection settings={settings} editable={inventory.editable} />

      <section className="rv-section" aria-labelledby="rv-used">
        <h2 id="rv-used">Em uso neste micro front-end</h2>
        <p>Componentes que este app já renderizou.</p>
        {used.length ? (
          <div className="rv-list">
            {used.map((c) => (
              <Row key={c.name} c={c} editable={inventory.editable} settings={settings} graph={graph} />
            ))}
          </div>
        ) : (
          <p>Nenhum ainda. Abra as páginas do app e volte aqui.</p>
        )}
      </section>

      {others.length ? (
        <section className="rv-section" aria-labelledby="rv-others">
          <h2 id="rv-others">Publicados no registry e não usados aqui</h2>
          <p>Você pode escolher a versão antes de o app começar a usar o componente.</p>
          <div className="rv-list">
            {others.map((c) => (
              <Row key={c.name} c={c} editable={inventory.editable} settings={settings} graph={graph} />
            ))}
          </div>
        </section>
      ) : null}

      {access === "granted" ? (
        <form action={logout} className="rv-toolbar">
          <button type="submit" className="rv-btn">
            Sair
          </button>
        </form>
      ) : null}
    </>
  );
}

const MODES: Record<LoadingMode, { title: string; body: string; nojs: boolean; unavailable: string }> = {
  streaming: {
    title: "Streaming",
    body: "A página sai na hora e cada componente chega logo em seguida, na mesma resposta. Primeiro byte mais rápido.",
    nojs: false,
    unavailable: "",
  },
  cache: {
    title: "Cache sob demanda",
    body: "O primeiro acesso renderiza no servidor e guarda; os próximos recebem a página completa na hora. Revalida sozinho e quando sai versão nova.",
    nojs: true,
    unavailable: "Precisa de Cache Components no app (cacheComponents no next.config).",
  },
  blocking: {
    title: "Bloqueante",
    body: "A resposta espera os componentes a cada requisição e sai completa. O primeiro byte demora o tempo do componente mais lento.",
    nojs: true,
    unavailable: "Com Cache Components, o Next exige streaming em tudo que é dinâmico.",
  },
};
const LIFE_LABEL = { minutes: "a cada minuto", hours: "a cada hora", days: "a cada dia" } as const;

function LoadingSection({ settings, editable }: { settings: HostSettings; editable: boolean }) {
  const r = rendering();
  const avail = availableModes(r);
  const eff = effectiveLoading(settings, r);
  return (
    <section className="rv-section" aria-labelledby="rv-loading">
      <h2 id="rv-loading">Carregamento dos componentes</h2>
      <p>
        <b>Padrão do app</b>: vale para os locais em &ldquo;Automático&rdquo; que não declaram o modo no código. Cada local
        pode ter o seu: no card de cada componente (&ldquo;Em uso nestas páginas&rdquo;) ou no código, com <code>load</code>
        {r === "ppr" ? <> e <code>revalidate</code> (app com Cache Components / PPR).</> : " (app sem Cache Components)."}
      </p>
      <form key={`${eff.mode}:${eff.cacheLife}`} action={saveLoading} className="rv-modes-form">
        <fieldset className="rv-modes" disabled={!editable}>
          <legend className="rv-sr">Modo de carregamento</legend>
          {(Object.keys(MODES) as LoadingMode[]).map((m) => {
            const info = MODES[m];
            const ok = avail.includes(m);
            return (
              <label key={m} className="rv-mode" data-disabled={!ok || undefined}>
                <span className="rv-mode-head">
                  <input type="radio" name="loading" value={m} defaultChecked={eff.mode === m} disabled={!ok} />
                  <b>{info.title}</b>
                  {eff.mode === m ? <span className="rv-mode-tag">em uso</span> : null}
                </span>
                <span className="rv-mode-body">{ok ? info.body : info.unavailable}</span>
                {ok ? (
                  <span className={info.nojs ? "rv-mode-nojs is-ok" : "rv-mode-nojs"}>
                    {info.nojs ? "funciona sem JavaScript" : "sem JavaScript, os componentes não aparecem"}
                  </span>
                ) : null}
                {m === "cache" && ok ? (
                  <span className="rv-mode-life">
                    Revalidar
                    <select name="cacheLife" defaultValue={eff.cacheLife} className="rv-select" aria-label="Revalidação do cache">
                      {(Object.keys(LIFE_LABEL) as (keyof typeof LIFE_LABEL)[]).map((l) => (
                        <option key={l} value={l}>
                          {LIFE_LABEL[l]}
                        </option>
                      ))}
                    </select>
                  </span>
                ) : null}
              </label>
            );
          })}
        </fieldset>
        {editable ? (
          <div className="rv-actions">
            <button type="submit" className="rv-btn rv-btn-primary">
              Salvar modo
            </button>
            <p className="rv-saved">
              {eff.configured ? `Alterado em ${settings.updatedAt ? time(settings.updatedAt) : "—"}` : "Padrão do app (ainda não configurado)"}
              {r === "ppr" ? " · componentes por usuário (ex.: carrinho) usam sempre streaming." : ""}
            </p>
          </div>
        ) : null}
      </form>
    </section>
  );
}

const MODE_SHORT: Record<LoadingMode, string> = { streaming: "streaming", cache: "cache sob demanda", blocking: "bloqueante" };

const SOURCE_LABEL: Record<SlotSource, string> = { tela: "na tela", código: "no código", "padrão do app": "padrão do app", "por usuário": "por usuário" };

/**
 * Locais de uso de UM componente neste app (os <RemoteSlot> do código), cada um com o seu modo:
 * as três opções aparecem; as que o local não aceita ficam desabilitadas, com o motivo e o que
 * mudar na implementação para liberar.
 */
type Graph = Record<string, string[]>;

/** Caminhos de <Remote> de `from` até `to` (from › … › to), sem repetir componente (ciclo). */
function chainsTo(graph: Graph, from: string, to: string, path: string[] = [from]): string[][] {
  const out: string[][] = [];
  for (const child of graph[from] ?? []) {
    if (path.includes(child)) continue;
    if (child === to) out.push([...path, child]);
    else out.push(...chainsTo(graph, child, to, [...path, child]));
  }
  return out;
}

function Places({ name, settings, editable, graph }: { name: string; settings: HostSettings; editable: boolean; graph: Graph }) {
  const all = slotUsages();
  const usages = all.filter((u) => u.name === name);
  // dentro de outro componente: a página tem o <RemoteSlot> do pai, e o pai renderiza este por <Remote>
  const nested = all.flatMap((u) => chainsTo(graph, u.name, name).map((chain) => ({ u, chain })));
  return (
    <section className="rv-places" aria-label={`Onde ${name} é usado neste app`}>
      <h4>Em uso nestas páginas</h4>
      {usages.map((u) => (
        <PlaceRow key={`${u.file}:${u.line}`} u={u} settings={settings} editable={editable} />
      ))}
      {nested.map(({ u, chain }) => (
        <div key={`${u.file}:${u.line}:${chain.join(">")}`} className="rv-place">
          <div className="rv-place-where">
            <code className="rv-place-route">{u.route}</code>
            <span className="rv-dim rv-where">
              dentro de {chain[0]}
              {u.place ? <> · local {u.place}</> : null} · {chain.join(" › ")}
            </span>
            <span className="rv-place-now">
              <span className="rv-pill is-pinned">o modo é o de {chain[0]}</span>
            </span>
          </div>
        </div>
      ))}
      {usages.length + nested.length === 0 ? (
        <p className="rv-saved">
          Nenhuma página deste app usa este componente agora (nem direto, por <code>&lt;RemoteSlot&gt;</code>, nem dentro de
          outro componente).
        </p>
      ) : null}
    </section>
  );
}

function PlaceRow({ u, settings, editable }: { u: SlotUsage; settings: HostSettings; editable: boolean }) {
  const app = effectiveLoading(settings);
  const eff = slotLoading(app, u, undefined, settings.places);
  const options = placeModes(u);
  const chosen = u.place ? settings.places?.[u.place] : undefined;
  const auto = slotLoading(app, { ...u, place: undefined });
  const reasons = [...new Set(Object.values(options).flatMap((o) => (o.ok ? [] : [o.reason!])))];
  return (
    <div className="rv-place">
      <div className="rv-place-where">
        <code className="rv-place-route">{u.route}</code>
        <span className="rv-dim rv-where">
          {u.place ? <>local {u.place} · </> : null}
          {u.file}:{u.line}
        </span>
        <span className="rv-place-now">
          {MODE_SHORT[eff.mode]}
          {eff.mode === "cache" ? <span className="rv-dim"> · {LIFE_LABEL[eff.cacheLife]}</span> : null}
          <span className={eff.source === "tela" || eff.source === "código" ? "rv-pill is-live" : "rv-pill is-pinned"}>{SOURCE_LABEL[eff.source]}</span>
        </span>
      </div>

      {u.place && editable ? (
        <form key={`${chosen?.load ?? "auto"}:${chosen?.revalidate ?? ""}`} action={savePlaceLoading} className="rv-place-form">
          <input type="hidden" name="place" value={u.place} />
          <fieldset className="rv-seg">
            <legend className="rv-sr">Modo de {u.name} em {u.route}</legend>
            <label className="rv-seg-opt">
              <input type="radio" name="load" value="auto" defaultChecked={!chosen} />
              <span>
                Automático <span className="rv-dim">({SOURCE_LABEL[auto.source]}: {MODE_SHORT[auto.mode]})</span>
              </span>
            </label>
            {(Object.keys(MODES) as LoadingMode[]).map((m) => (
              <label key={m} className="rv-seg-opt" data-disabled={!options[m].ok || undefined} title={options[m].reason}>
                <input type="radio" name="load" value={m} defaultChecked={chosen?.load === m} disabled={!options[m].ok} />
                <span>{MODES[m].title}</span>
              </label>
            ))}
          </fieldset>
          {options.cache.ok ? (
            <label className="rv-mode-life">
              Revalidar
              <select name="revalidate" defaultValue={chosen?.revalidate ?? u.revalidate ?? app.cacheLife} className="rv-select" aria-label="Revalidação do cache deste local">
                {(Object.keys(LIFE_LABEL) as (keyof typeof LIFE_LABEL)[]).map((l) => (
                  <option key={l} value={l}>
                    {LIFE_LABEL[l]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button type="submit" className="rv-btn">
            Salvar
          </button>
        </form>
      ) : !u.place ? (
        <p className="rv-saved">
          Sem <code>place</code> no código: o modo deste uso só muda pelo código (<code>load</code>).
        </p>
      ) : null}

      {reasons.map((r) => (
        <p key={r} className="rv-place-warn">
          {r}
        </p>
      ))}
    </div>
  );
}

function Status({ c }: { c: InventoryItem }) {
  if (c.cycle) {
    return (
      <>
        <span className="rv-pill is-danger">Ciclo</span>
        <p>
          As versões em uso formam um ciclo: <strong>{c.cycle.join(" → ")}</strong>. O motor corta o ciclo na hora de
          renderizar (o filho repetido cai no fallback). Troque uma das versões.
        </p>
      </>
    );
  }
  const outOfRange = c.uses.filter((u) => !u.ok);
  if (outOfRange.length) {
    return (
      <>
        <span className="rv-pill is-warn">Filho fora da faixa</span>
        <p>
          {outOfRange.map((u) => `${u.name} está em ${u.version ?? "—"}, mas ${c.name} pede ${u.range}`).join("; ")}.
        </p>
      </>
    );
  }
  if (c.pinMissing && c.policy.mode === "pinned") {
    return (
      <>
        <span className="rv-pill is-danger">Versão fixada não existe</span>
        <p>
          A {c.policy.version} não está no manifesto. Usando <strong>{c.version}</strong> até alguém escolher outra.
        </p>
      </>
    );
  }
  if (c.divergent) {
    return (
      <>
        <span className="rv-pill is-warn">Divergente</span>
        <p>
          Usa <strong>{c.version}</strong>, mas já existe a <strong>{c.latest}</strong>.
        </p>
      </>
    );
  }
  if (c.policy.mode === "latest") {
    return (
      <>
        <span className="rv-pill is-live">Sempre a mais recente</span>
        <p>Quando sair uma versão nova, este app passa a usá-la sozinho.</p>
      </>
    );
  }
  return (
    <>
      <span className="rv-pill is-pinned">Fixado na mais recente</span>
      <p>Uma versão nova não entra sozinha: aparece aqui como divergência.</p>
    </>
  );
}

/** Prévia inicial: a versão em uso pelo app, renderizada junto com a página. */
async function InitialPreview({ c }: { c: InventoryItem }) {
  return renderRemote({
    name: c.name,
    version: c.version,
    preview: true,
    props: c.preview?.props ?? {},
    fallback: <p className="rv-preview-error">Não foi possível renderizar a prévia.</p>,
  });
}

function Row({ c, editable, settings, graph }: { c: InventoryItem; editable: boolean; settings: HostSettings; graph: Graph }) {
  const pinned = c.policy.mode === "pinned";
  const selected = pinned && c.policy.mode === "pinned" ? c.policy.version : c.latest;
  const state = c.cycle || c.pinMissing ? "missing" : c.divergent || c.uses.some((u) => !u.ok) ? "divergent" : "ok";
  return (
    <article className="rv-row" data-state={state} aria-labelledby={`rv-${c.name}`}>
      <div className="rv-id">
        <h3 id={`rv-${c.name}`}>{c.name}</h3>
        <div className="rv-tags">
          {c.owner ? <span className="rv-tag is-owner">time {c.owner}</span> : null}
          <span className="rv-tag">{KIND_LABEL[c.kind]}</span>
          <span className="rv-tag">{c.versions.length === 1 ? "1 versão" : `${c.versions.length} versões`}</span>
          {c.uses.map((u) => (
            <span key={`u-${u.name}`} className={u.ok ? "rv-tag" : "rv-tag is-warn"} title={`Renderiza ${u.name} dentro dele; aceita ${u.range}`}>
              usa {u.name} {u.range}
              {u.version ? ` → ${u.version}` : " → ausente"}
            </span>
          ))}
          {c.requires.map((r) => (
            <span key={`r-${r.contract}`} className={r.provider ? "rv-tag" : "rv-tag is-warn"} title="Dado de outro time, buscado pelo motor">
              dados {r.contract}@{r.version} {r.provider ? `de ${r.provider}` : "sem dono"}
            </span>
          ))}
          {c.provides.map((p) => (
            <span key={`p-${p.contract}`} className="rv-tag is-live" title="Dado que este time oferece (loader no servidor dele)">
              oferece {p.contract}@{p.version}
            </span>
          ))}
          {c.events.emits.map((e) => (
            <span key={`e-${e}`} className="rv-tag" title="Evento de página que este componente dispara">
              dispara {e}
            </span>
          ))}
          {c.events.listens.map((e) => (
            <span key={`l-${e}`} className="rv-tag" title="Evento de página que este componente escuta">
              escuta {e}
            </span>
          ))}
          {Object.entries(c.embeds).map(([dep, v]) => (
            <span key={dep} className="rv-tag" title={`A ${c.version} embute a regra de ${dep} nesta versão`}>
              regra de {dep}@{v}
            </span>
          ))}
        </div>
        <div className="rv-now">
          <span className="rv-label">em uso</span>
          <span className="rv-ver">{c.version}</span>
        </div>
      </div>

      <div className="rv-status">
        <Status c={c} />
        {editable && (c.divergent || c.pinMissing) ? (
          <form action={savePolicy}>
            <input type="hidden" name="name" value={c.name} />
            <input type="hidden" name="intent" value="update" />
            <button type="submit" className="rv-btn rv-btn-warn">
              Usar a {c.latest}
            </button>
          </form>
        ) : null}
      </div>

      {editable ? (
        // key: remonta o formulário quando a política salva muda (os campos voltam a refletir o servidor)
        <form key={`${c.policy.mode}:${selected}`} action={savePolicy} className="rv-policy">
          <input type="hidden" name="name" value={c.name} />
          <fieldset>
            <legend className="rv-sr">Versão de {c.name}</legend>
            <label className="rv-opt">
              <input type="radio" name="mode" value="latest" defaultChecked={!pinned} />
              <span>Sempre a mais recente</span>
            </label>
            <label className="rv-opt">
              <input type="radio" name="mode" value="pinned" defaultChecked={pinned} />
              <span>Fixar na versão</span>
              <select name="version" defaultValue={selected} className="rv-select" aria-label={`Versão fixa de ${c.name}`}>
                {c.versions.map((v) => (
                  <option key={v.version} value={v.version}>
                    {v.version}
                    {v.version === c.latest ? " (mais recente)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          <div className="rv-actions">
            <button type="submit" className="rv-btn rv-btn-primary">
              Salvar
            </button>
          </div>
          {c.updatedAt ? <p className="rv-saved">Alterado em {time(c.updatedAt)}</p> : null}
        </form>
      ) : (
        <p className="rv-saved">Este app não tem onde guardar a escolha de versão (sem store configurado).</p>
      )}

      {c.preview ? (
        // key: depois de salvar, a prévia recomeça da versão que o app passou a usar
        <VersionPreview key={c.version} name={c.name} current={c.version} latest={c.latest} width={c.preview.width}>
          <Suspense fallback={<div className="rv-preview-loading">carregando prévia…</div>}>
            <InitialPreview c={c} />
          </Suspense>
        </VersionPreview>
      ) : (
        <p className="rv-saved">Sem prévia: o componente não declara <code>mfe.preview</code> no package.json.</p>
      )}

      <Places name={c.name} settings={settings} editable={editable} graph={graph} />

      <details className="rv-history">
        <summary>Versões publicadas</summary>
        <ol>
          {c.versions.map((v) => (
            <li key={v.version}>
              <b>{v.version}</b>
              <span>
                publicada {time(v.publishedAt)} · {kb(v.bytes)}
              </span>
              {v.version === c.version ? <em>em uso</em> : <span />}
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}
