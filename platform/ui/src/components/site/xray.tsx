"use client";

// Raio-X do host: mostra onde começa e termina cada componente que chegou em runtime.
// Não tem dados próprios: lê os atributos data-remote-* que o motor (@poc/remote-next)
// grava em cada fronteira — nome, versão, tipo, hidratação, origem, status, tempo de render.
import * as React from "react";
import { createPortal } from "react-dom";

type Item = {
  key: string;
  name: string;
  /** time dono */
  owner: string;
  version: string;
  /** maior versão publicada; diferente de `version` = host fixado numa anterior */
  latest: string;
  kind: string;
  hydrate: string;
  origin: string;
  status: string;
  ms: string;
  cache: boolean;
  fixed: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};

type Snapshot = { items: Item[]; docW: number; docH: number; gutter: number };

const port = (origin: string) => (origin ? ":" + (origin.split(":")[1] ?? origin) : "");

function collect(): Snapshot {
  const els = Array.from(document.querySelectorAll<HTMLElement>("[data-remote-name]"));
  const items: Item[] = [];
  els.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    const fixed = !!el.closest("[data-xray-fixed]");
    const d = el.dataset;
    items.push({
      key: `${d.remoteName}-${i}`,
      name: d.remoteName ?? "?",
      owner: d.remoteOwner ?? "",
      version: d.remoteVersion ?? "",
      latest: d.remoteLatest ?? "",
      kind: d.remoteKind ?? "?",
      hydrate: d.remoteHydrate ?? "—",
      origin: d.remoteOrigin ?? "",
      status: d.remoteStatus ?? "?",
      ms: d.remoteRenderMs ?? "",
      cache: d.remoteCache === "use cache",
      fixed,
      x: r.left + (fixed ? 0 : window.scrollX),
      y: r.top + (fixed ? 0 : window.scrollY),
      w: r.width,
      h: r.height,
    });
  });
  const wrap = document.querySelector(".host-main .host-wrap") ?? document.querySelector(".host-wrap");
  const gutter = wrap ? wrap.getBoundingClientRect().left + 48 : 0;
  return { items, docW: document.documentElement.clientWidth, docH: document.documentElement.scrollHeight, gutter };
}

const fmtMs = (ms: string) => (ms ? Number(ms).toFixed(1).replace(".", ",") + " ms" : "—");
const LIVE = new Set(["hydrated", "streamed"]);

function statusText(it: Item) {
  if (it.kind === "island" && it.status === "hydrated") return "ssr → hydrated";
  if (it.kind === "client" && it.status === "hydrated") return "ssr → hydrated";
  if (it.kind === "rsc") return "streamed (Flight)";
  return it.status;
}

/** Linhas de sinal: um barramento por origem na margem esquerda, um ramo até cada fronteira. */
function Signals({ snap }: { snap: Snapshot }) {
  if (snap.gutter < 120) return null;
  const origins = [...new Set(snap.items.filter((i) => i.origin && !i.fixed).map((i) => i.origin))].sort();
  const busX = (o: string) => snap.gutter - 64 + origins.indexOf(o) * 28;
  const label = (o: string) =>
    (snap.items.some((i) => i.origin === o && i.kind === "rsc") ? "rsc " : "registry ") + port(o);
  const ys: Record<string, number[]> = {};
  const branches = snap.items
    .filter((i) => i.origin && !i.fixed)
    .map((i) => {
      const bx = busX(i.origin);
      const x = i.x + 22;
      const y = i.y - (origins.indexOf(i.origin) === 0 ? 16 : 9);
      (ys[i.origin] ??= []).push(y);
      return (
        <g key={i.key}>
          <path className="rt-signal__branch" d={`M${bx} ${y} H${x} V${i.y - 2}`} />
          <circle cx={x} cy={i.y - 1} r={3} />
        </g>
      );
    });
  return (
    <svg className="rt-signal" width={snap.docW} height={snap.docH} viewBox={`0 0 ${snap.docW} ${snap.docH}`}>
      {branches}
      {origins.map((o) => {
        const top = Math.min(...ys[o]) - 120;
        const bottom = Math.max(...ys[o]);
        const bx = busX(o);
        return (
          <g key={o}>
            <path className="rt-signal__bus" d={`M${bx} ${top} V${bottom}`} />
            <circle cx={bx} cy={top} r={4} />
            <text transform={`translate(${bx - 9} ${top + 14}) rotate(-90)`} textAnchor="end">
              {label(o)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Tag({ it }: { it: Item }) {
  const error = it.status.startsWith("erro");
  // posição: canto superior esquerdo; caixas largas levam a etiqueta no canto inferior
  // direito (não cobre o título); no cabeçalho, abaixo do badge.
  let style: React.CSSProperties;
  if (it.fixed) style = { left: it.x + it.w + 6, top: it.y + it.h + 12, transform: "translateX(-100%)" };
  // faixa larga e baixa (ex.: fallback): etiqueta acima, à direita, sem cobrir o conteúdo
  else if (it.w > 600 && it.h < 160) style = { left: it.x + it.w, top: it.y - 12, transform: "translate(-100%, -100%)" };
  else if (it.w > 600) style = { left: it.x + it.w - 10, top: it.y + it.h - 10, transform: "translate(-100%, -100%)" };
  else style = { left: it.x + 10, top: it.y + 10 };
  return (
    <div className={`rt-tag${it.fixed ? " rt-tag--fixed" : ""}${error ? " rt-tag--error" : ""}`} style={style}>
      <span className="rt-tag__name">
        {it.name}
        {it.version ? "@" + it.version : ""}
      </span>
      <dl className="rt-tag__rows">
        {it.latest && it.version && it.latest !== it.version ? (
          <>
            <dt>versão</dt>
            <dd className="rt-tag__warn">existe {it.latest}</dd>
          </>
        ) : null}
        {it.owner ? (
          <>
            <dt>time</dt>
            <dd>{it.owner}</dd>
          </>
        ) : null}
        <dt>tipo</dt>
        <dd>
          {it.kind}
          {it.cache ? <span className="rt-tag__extra"> (use cache)</span> : null}
        </dd>
        <dt>hidrata</dt>
        <dd>{it.hydrate}</dd>
        <dt>render</dt>
        <dd>{fmtMs(it.ms)}</dd>
        <dt>status</dt>
        <dd className={LIVE.has(it.status) ? "rt-tag__live" : undefined}>{statusText(it)}</dd>
        <dt>origem</dt>
        <dd>{it.origin ? (it.kind === "rsc" ? "rsc " : "registry ") + port(it.origin) : "—"}</dd>
      </dl>
    </div>
  );
}

function Summary({ items }: { items: Item[] }) {
  const byOrigin = new Map<string, number>();
  for (const i of items) if (i.origin) byOrigin.set(i.origin, (byOrigin.get(i.origin) ?? 0) + 1);
  const fallback = items.filter((i) => i.status.startsWith("erro")).length;
  const hydrated = items.filter((i) => i.status === "hydrated").length;
  const parts = [...byOrigin].sort().map(([o, n]) => `${n} de ${port(o)}`);
  if (fallback) parts.push(`${fallback} em fallback`);
  return (
    <p>
      <strong>{items.length} fronteiras</strong>: {parts.join(", ")}. {hydrated} hidratadas.
    </p>
  );
}

export function XRay() {
  const [on, setOn] = React.useState(false);
  const [snap, setSnap] = React.useState<Snapshot>({ items: [], docW: 0, docH: 0, gutter: 0 });
  const layer = React.useRef<HTMLDivElement>(null);

  // estado inicial pela URL (#xray) + atalho de teclado X
  React.useEffect(() => {
    if (location.hash === "#xray") setOn(true);
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if ((e.key === "x" || e.key === "X") && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        setOn((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    document.body.classList.toggle("is-xray", on);
    if (on) history.replaceState(null, "", "#xray");
    else if (location.hash === "#xray") history.replaceState(null, "", location.pathname + location.search);
    if (!on) return;

    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSnap(collect()));
    };
    measure();
    // componentes chegam em streaming e hidratam depois: re-mede quando o DOM muda
    // (ignorando as mudanças da própria camada do Raio-X)
    const mo = new MutationObserver((recs) => {
      if (recs.some((r) => !layer.current?.contains(r.target))) measure();
    });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-remote-status"] });
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [on]);

  return (
    <>
      {on
        ? createPortal(
            <div className="rt-xray" ref={layer} aria-hidden="true">
              <Signals snap={snap} />
              {snap.items.map((it) => (
                <Tag key={it.key} it={it} />
              ))}
            </div>,
            document.body,
          )
        : null}
      <div className="rt-summary" role="status" aria-live="polite" id="rt-summary">
        {on ? <Summary items={snap.items} /> : null}
      </div>
      <button
        className="rt-toggle"
        type="button"
        aria-pressed={on}
        aria-describedby="rt-summary"
        onClick={() => setOn((v) => !v)}
      >
        <span className="rt-toggle__track" aria-hidden="true">
          <span className="rt-toggle__thumb" />
        </span>
        Raio-X
        <span className="rt-toggle__key" aria-hidden="true">
          X
        </span>
      </button>
    </>
  );
}
