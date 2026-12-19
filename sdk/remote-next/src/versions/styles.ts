// Estilo da tela de versões. A tela vem do motor, não do design system do host: o CSS é
// próprio (prefixo .rv-) e lê os tokens do shadcn do host quando existem (--card, --border,
// --muted-foreground...), com valores de reserva para hosts sem esses tokens.
export const versionsCss = /* css */ `
.rv { --rv-bg: var(--background, #121212); --rv-fg: var(--foreground, #eeeae2); --rv-card: var(--card, #1b1b1a);
  --rv-muted: var(--muted-foreground, #aba69b); --rv-faint: var(--faint, #8f8a80); --rv-border: var(--border, #34332f);
  --rv-strong: var(--input, #4a4944); --rv-accent: var(--accent, #242422); --rv-signal: var(--signal, #8cff6e);
  --rv-signal-ink: var(--signal-ink, #0d1a08); --rv-warn: var(--warning, #f2b84b); --rv-danger: var(--destructive, #ff6b5e);
  --rv-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  --rv-display: var(--font-display, var(--font-sans, system-ui, sans-serif));
  color: var(--rv-fg); max-width: 1120px; margin: 0 auto; padding: 40px 16px 24px; }
@media (min-width: 768px) { .rv { padding: 64px 48px 24px; } }
.rv *:focus-visible { outline: 2px solid var(--rv-signal); outline-offset: 2px; }
.rv code { font-family: var(--rv-mono); font-size: .92em; }
.rv-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.rv-eyebrow { font-family: var(--rv-mono); font-size: 13px; color: var(--rv-muted); margin: 0 0 14px; }
.rv-eyebrow b { color: var(--rv-signal); font-weight: 500; }
.rv h1 { font-family: var(--rv-display); font-weight: 700; letter-spacing: -.03em; line-height: 1;
  font-size: clamp(34px, 5vw, 56px); margin: 0; }
.rv-lede { color: var(--rv-muted); font-size: 17px; line-height: 1.55; max-width: 62ch; margin: 18px 0 0; }

.rv-facts { display: flex; flex-wrap: wrap; gap: 8px 28px; margin: 28px 0 0; padding: 18px 0 0; border-top: 1px solid var(--rv-border); }
.rv-facts div { display: flex; flex-direction: column; gap: 4px; }
.rv-facts dt { font-size: 12px; color: var(--rv-faint); }
.rv-facts dd { margin: 0; font-family: var(--rv-mono); font-size: 15px; }
.rv-facts dd.is-warn { color: var(--rv-warn); }

.rv-alert { display: flex; gap: 12px; align-items: flex-start; margin: 28px 0 0; padding: 14px 16px; border-radius: 10px;
  border: 1px solid color-mix(in oklab, var(--rv-warn) 45%, transparent); background: color-mix(in oklab, var(--rv-warn) 9%, transparent);
  color: var(--rv-fg); font-size: 15px; line-height: 1.5; }
.rv-alert::before { content: ""; flex: none; width: 8px; height: 8px; margin-top: 8px; border-radius: 99px; background: var(--rv-warn); }

.rv-section { margin-top: 48px; }
.rv-section > h2 { font-family: var(--rv-display); font-weight: 700; font-size: 22px; letter-spacing: -.015em; margin: 0 0 4px; }
.rv-section > p { margin: 0 0 18px; color: var(--rv-muted); font-size: 15px; }
.rv-list { display: grid; gap: 12px; }
.rv-modes-form { display: grid; gap: 14px; }
.rv-modes { border: 0; margin: 0; padding: 0; display: grid; gap: 12px; min-width: 0; }
@media (min-width: 900px) { .rv-modes { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.rv-mode { display: grid; align-content: start; gap: 10px; padding: 18px; border-radius: 14px; border: 1px solid var(--rv-border);
  background: var(--rv-card); cursor: pointer; }
.rv-mode:has(input:checked) { border-color: var(--rv-signal); box-shadow: inset 0 0 0 1px var(--rv-signal); }
.rv-mode[data-disabled] { opacity: .5; cursor: not-allowed; }
.rv-mode-head { display: flex; align-items: center; gap: 10px; font-size: 16px; }
.rv-mode-head input { accent-color: var(--rv-signal); width: 16px; height: 16px; margin: 0; }
.rv-mode-tag { margin-left: auto; font-family: var(--rv-mono); font-size: 11px; color: var(--rv-signal); }
.rv-mode-body { color: var(--rv-muted); font-size: 14px; line-height: 1.5; }
.rv-mode-nojs { font-size: 12px; color: var(--rv-faint); }
.rv-mode-nojs.is-ok { color: var(--rv-signal); }
.rv-mode-life { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--rv-muted); }
.rv-modes-form:not(:has(input[value="cache"]:checked)) .rv-mode-life { opacity: .4; pointer-events: none; }

.rv-row { display: grid; gap: 18px; padding: 20px; border-radius: 14px; border: 1px solid var(--rv-border); background: var(--rv-card); }
.rv-row[data-state="divergent"], .rv-row[data-state="missing"] { border-color: color-mix(in oklab, var(--rv-warn) 40%, var(--rv-border)); }
.rv-row[data-state="missing"] { border-color: color-mix(in oklab, var(--rv-danger) 50%, var(--rv-border)); }
@media (min-width: 960px) {
  .rv-row { grid-template-columns: minmax(200px, 1fr) minmax(0, 1.25fr) minmax(330px, 1.5fr); align-items: start; }
  .rv-history { grid-column: 1 / -1; }
}
.rv-id h3 { font-family: var(--rv-mono); font-size: 17px; font-weight: 500; margin: 0; overflow-wrap: anywhere; }
.rv-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.rv-tag { font-family: var(--rv-mono); font-size: 12px; line-height: 1; padding: 6px 8px; border-radius: 6px;
  border: 1px solid var(--rv-strong); color: var(--rv-muted); }
.rv-tag.is-warn { border-color: color-mix(in oklab, var(--rv-warn) 55%, transparent); color: var(--rv-warn); }
.rv-tag.is-owner { border-color: var(--rv-fg); color: var(--rv-fg); }
.rv-tag.is-live { border-color: color-mix(in oklab, var(--rv-signal) 45%, transparent); color: var(--rv-signal); }
.rv-now { display: flex; align-items: baseline; gap: 10px; margin-top: 12px; }
.rv-label { font-size: 12px; color: var(--rv-faint); }
.rv-ver { font-family: var(--rv-mono); font-size: 22px; letter-spacing: -.01em; }

.rv-status { display: grid; gap: 10px; font-size: 15px; line-height: 1.5; }
.rv-pill { display: inline-flex; align-items: center; gap: 8px; width: max-content; max-width: 100%;
  font-size: 13px; font-weight: 600; padding: 5px 10px 5px 8px; border-radius: 99px; }
.rv-pill::before { content: ""; width: 8px; height: 8px; border-radius: 99px; background: currentColor; flex: none; }
.rv-pill.is-live { color: var(--rv-signal); background: color-mix(in oklab, var(--rv-signal) 12%, transparent); }
.rv-pill.is-pinned { color: var(--rv-muted); background: var(--rv-accent); }
.rv-pill.is-warn { color: var(--rv-warn); background: color-mix(in oklab, var(--rv-warn) 13%, transparent); }
.rv-pill.is-danger { color: var(--rv-danger); background: color-mix(in oklab, var(--rv-danger) 13%, transparent); }
.rv-status p { margin: 0; color: var(--rv-muted); }
.rv-status strong { color: var(--rv-fg); font-family: var(--rv-mono); font-weight: 500; }

.rv-policy { display: grid; gap: 10px; }
.rv-policy fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 8px; min-width: 0; }
.rv-opt { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border-radius: 10px;
  border: 1px solid var(--rv-border); cursor: pointer; font-size: 15px; }
.rv-opt:has(input:checked) { border-color: var(--rv-strong); background: var(--rv-accent); }
.rv-opt input[type="radio"] { accent-color: var(--rv-signal); width: 16px; height: 16px; margin: 0; flex: none; }
.rv-opt span { flex: 1; white-space: nowrap; }
.rv-select { font: inherit; font-family: var(--rv-mono); font-size: 14px; color: var(--rv-fg); background: var(--rv-bg);
  border: 1px solid var(--rv-strong); border-radius: 8px; height: 34px; padding: 0 8px; flex: none; }
.rv-policy:has(input[value="latest"]:checked) .rv-select { opacity: .4; pointer-events: none; }
.rv-actions { display: flex; flex-wrap: wrap; gap: 8px; }

.rv-btn { font: inherit; font-size: 15px; font-weight: 600; min-height: 44px; padding: 0 18px; border-radius: 99px; cursor: pointer;
  border: 1px solid var(--rv-strong); background: transparent; color: var(--rv-fg); transition: background-color .15s, opacity .15s; }
.rv-btn:hover { background: var(--rv-accent); }
.rv-btn:disabled { opacity: .5; cursor: default; }
.rv-btn-primary { background: var(--rv-fg); color: var(--rv-bg); border-color: var(--rv-fg); }
.rv-btn-primary:hover { background: color-mix(in oklab, var(--rv-fg) 88%, transparent); }
.rv-btn-warn { border-color: color-mix(in oklab, var(--rv-warn) 55%, transparent); color: var(--rv-warn); }
.rv-btn-warn:hover { background: color-mix(in oklab, var(--rv-warn) 12%, transparent); }
.rv-saved { font-size: 13px; color: var(--rv-faint); margin: 0; }

.rv-preview { border: 1px solid var(--rv-border); border-radius: 12px; overflow: hidden; }
@media (min-width: 960px) { .rv-preview { grid-column: 1 / -1; } }
.rv-preview-bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; padding: 10px 14px;
  border-bottom: 1px solid var(--rv-border); font-size: 13px; color: var(--rv-muted); }
.rv-preview-bar b { font-family: var(--rv-mono); font-weight: 500; color: var(--rv-fg); }
.rv-preview-note { color: var(--rv-signal); }
.rv-preview-state { color: var(--rv-faint); }
.rv-stage { padding: 20px; background: var(--rv-bg); transition: opacity .2s; }
.rv-stage[data-pending] { opacity: .45; }
.rv-stage-inner { margin: 0 auto; }
.rv-preview-loading, .rv-preview-error { margin: 0; padding: 24px 0; text-align: center; font-size: 14px; color: var(--rv-faint); }
.rv-preview-error { color: var(--rv-danger); }
.rv-history summary { cursor: pointer; font-size: 14px; color: var(--rv-muted); min-height: 32px; display: flex; align-items: center; width: max-content; }
.rv-history summary:hover { color: var(--rv-fg); }
.rv-history ol { list-style: none; margin: 8px 0 0; padding: 0; display: grid; border-top: 1px solid var(--rv-border); }
.rv-history li { display: grid; grid-template-columns: 96px 1fr auto; gap: 12px; align-items: baseline; padding: 9px 0;
  border-bottom: 1px solid var(--rv-border); font-size: 14px; color: var(--rv-muted); }
.rv-history li b { font-family: var(--rv-mono); font-weight: 500; color: var(--rv-fg); }
.rv-history li em { font-style: normal; font-family: var(--rv-mono); font-size: 12px; color: var(--rv-signal); }

.rv-places { grid-column: 1 / -1; display: grid; gap: 10px; }
.rv-places h4 { margin: 4px 0 0; font-size: 14px; font-weight: 500; color: var(--rv-muted); }
.rv-place { display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--rv-border); background: var(--rv-bg); }
.rv-place-where { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }
.rv-place-route { font-size: 15px; }
.rv-place-now { margin-left: auto; display: inline-flex; align-items: center; gap: 10px; font-size: 14px; }
.rv-place-form { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.rv-seg { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; border: 0; }
.rv-seg-opt { display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 99px; border: 1px solid var(--rv-border);
  font-size: 13px; cursor: pointer; }
.rv-seg-opt input { accent-color: var(--rv-signal); margin: 0; }
.rv-seg-opt:has(input:checked) { border-color: var(--rv-signal); }
.rv-seg-opt[data-disabled] { opacity: .45; cursor: not-allowed; text-decoration: line-through; text-decoration-color: var(--rv-faint); }
.rv-place-warn { margin: 0; font-size: 13px; line-height: 1.5; color: var(--rv-warn); }
.rv-place-warn::before { content: "⚠ "; }
.rv-usages { margin-top: 32px; }
.rv-usages h3 { margin: 0 0 12px; font-family: var(--rv-display); font-size: 18px; }
.rv-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.rv-table th { text-align: left; font-weight: 500; font-size: 12px; color: var(--rv-faint); padding: 0 12px 8px 0; border-bottom: 1px solid var(--rv-border); }
.rv-table td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--rv-border); vertical-align: middle; }
.rv-table td:last-child { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.rv-dim { color: var(--rv-faint); }
.rv-where { font-family: var(--rv-mono); font-size: 12px; }
.rv-panel { margin-top: 36px; max-width: 520px; padding: 24px; border-radius: 14px; border: 1px solid var(--rv-border); background: var(--rv-card); }
.rv-panel h2 { font-family: var(--rv-display); font-weight: 700; font-size: 22px; margin: 0 0 8px; }
.rv-panel p { color: var(--rv-muted); margin: 0 0 18px; line-height: 1.55; }
.rv-login { display: grid; gap: 8px; }
.rv-login-row { display: flex; gap: 8px; }
.rv-input { flex: 1; min-width: 0; font: inherit; font-family: var(--rv-mono); color: var(--rv-fg); background: var(--rv-bg);
  border: 1px solid var(--rv-strong); border-radius: 10px; min-height: 44px; padding: 0 12px; }
.rv-input[aria-invalid] { border-color: var(--rv-danger); }
.rv-help, .rv-error { font-size: 13px; margin: 0; color: var(--rv-faint); }
.rv-error { color: var(--rv-danger); }
.rv-toolbar { display: flex; justify-content: flex-end; margin-top: 16px; }

.rv-skeleton { margin-top: 48px; display: grid; gap: 12px; }
.rv-skeleton div { height: 132px; border-radius: 14px; background: var(--rv-card); border: 1px solid var(--rv-border); }
@media (prefers-reduced-motion: reduce) { .rv-btn, .rv-stage { transition: none; } }
`;
