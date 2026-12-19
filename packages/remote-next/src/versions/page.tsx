import { Suspense } from "react";
import { connection } from "next/server";
import type { Inventory, InventoryItem } from "@poc/remote-runtime/server";
import { registry } from "../registry.js";
import { getAccess } from "./access.js";
import { logout, savePolicy } from "./actions.js";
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

      <section className="rv-section" aria-labelledby="rv-used">
        <h2 id="rv-used">Em uso neste micro front-end</h2>
        <p>Componentes que este app já renderizou.</p>
        {used.length ? (
          <div className="rv-list">
            {used.map((c) => (
              <Row key={c.name} c={c} editable={inventory.editable} />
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
              <Row key={c.name} c={c} editable={inventory.editable} />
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

function Status({ c }: { c: InventoryItem }) {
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

function Row({ c, editable }: { c: InventoryItem; editable: boolean }) {
  const pinned = c.policy.mode === "pinned";
  const selected = pinned && c.policy.mode === "pinned" ? c.policy.version : c.latest;
  const state = c.pinMissing ? "missing" : c.divergent ? "divergent" : "ok";
  return (
    <article className="rv-row" data-state={state} aria-labelledby={`rv-${c.name}`}>
      <div className="rv-id">
        <h3 id={`rv-${c.name}`}>{c.name}</h3>
        <div className="rv-tags">
          <span className="rv-tag">{KIND_LABEL[c.kind]}</span>
          <span className="rv-tag">{c.versions.length === 1 ? "1 versão" : `${c.versions.length} versões`}</span>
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
