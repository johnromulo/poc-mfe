// Regras de publicação compartilhadas pelo lado do time (team-publish) e pelo hub.
import { findCycle, satisfies, type VersionEntry } from "@poc/remote-runtime/manifest";

/** Catálogo: nome do componente → versão → entrada. */
export type Catalog = Record<string, Record<string, VersionEntry>>;

/** Identidade do conteúdo de uma versão (o publishedAt não conta). */
export function fingerprint(e: VersionEntry | undefined): string {
  // campos opcionais entram só quando existem: versões antigas (sem eles) continuam com a mesma impressão
  return JSON.stringify(e && [...fingerprintParts(e), ...(e.skeleton ? [["skeleton", e.skeleton.integrity]] : []), ...laterParts(e)]);
}

/** Campos que vieram depois do esqueleto (app mobile): entram em todos os formatos de impressão. */
function laterParts(e: VersionEntry): unknown[] {
  return [...(e.native ? [["native", e.native.integrity]] : []), ...(e.screen ? [["screen", e.screen]] : [])];
}

/**
 * Mesma versão? Compara com a impressão guardada no índice do hub. Aceita também os formatos de
 * quando o esqueleto (mfe.skeleton) entrou: gravado por um hub que ainda não o conhecia, ou com ele
 * no meio da lista. Sem isso, versões já aceitas pareceriam alteradas. (Só o esqueleto é tolerado:
 * qualquer outro campo novo numa versão aceita é mudança.)
 */
export function fingerprintMatches(seen: string, e: VersionEntry, wasBackfill = false): boolean {
  if (seen === fingerprint(e)) return true;
  // backfill nativo: a versão aceita antes do app mobile só GANHOU o bundle nativo (o resto é igual)
  if (e.nativeBackfill && e.native) {
    const { native: _native, nativeBackfill: _flag, ...before } = e;
    // ...ou o bundle retroativo foi regerado — só se a versão aceita antes JÁ era retroativa (o hub
    // confere no manifesto que aceitou); o bundle nativo de uma versão que nasceu com ele não muda
    return fingerprintMatches(seen, before) || (wasBackfill && fingerprintMatches(withoutNative(seen), before));
  }
  const parts = fingerprintParts(e);
  const later = laterParts(e);
  return (
    // aceita por um hub anterior ao esqueleto (ele não via o campo)
    seen === JSON.stringify([...parts, ...later]) ||
    seen === JSON.stringify([...parts.slice(0, 6), e.skeleton?.integrity ?? null, ...parts.slice(6), ...later])
  );
}

/** A impressão guardada sem a parte do bundle nativo (para comparar só o que a web recebe). */
function withoutNative(seen: string): string {
  try {
    const parts = JSON.parse(seen) as unknown[];
    return Array.isArray(parts) ? JSON.stringify(parts.filter((p) => !(Array.isArray(p) && p[0] === "native"))) : seen;
  } catch {
    return seen;
  }
}

function fingerprintParts(e: VersionEntry): unknown[] {
  return [
      e.kind,
      e.hydrate,
      e.server?.integrity,
      e.client?.integrity,
      e.rsc?.url,
      e.css?.integrity,
      e.clientRefs,
      // declarações também são conteúdo da versão: mudou o que usa/consome/oferece → versão nova
      e.uses ?? {},
      e.requires ?? {},
      e.events ?? {},
      Object.fromEntries(Object.entries(e.provides ?? {}).map(([c, p]) => [c, [p.version, p.url]])),
  ];
}

/** Quais partes de uma versão mudaram (para a mensagem de erro). */
export function diffOf(a: VersionEntry, b: VersionEntry): string {
  const parts = {
    kind: [a.kind, b.kind],
    hydrate: [a.hydrate, b.hydrate],
    server: [a.server?.integrity, b.server?.integrity],
    client: [a.client?.integrity, b.client?.integrity],
    rsc: [a.rsc?.url, b.rsc?.url],
    css: [a.css?.integrity, b.css?.integrity],
    skeleton: [a.skeleton?.integrity, b.skeleton?.integrity],
    native: [a.native?.integrity, b.native?.integrity],
    screen: [JSON.stringify(a.screen), JSON.stringify(b.screen)],
    clientRefs: [String(a.clientRefs), String(b.clientRefs)],
    declarações: [JSON.stringify([a.uses, a.requires, a.events, a.provides]), JSON.stringify([b.uses, b.requires, b.events, b.provides])],
  };
  return Object.entries(parts)
    .filter(([, [x, y]]) => x !== y)
    .map(([k]) => k)
    .join(", ");
}

/**
 * Confere as declarações das versões novas contra o catálogo inteiro (todos os times):
 * filhos e contratos precisam existir e ser atendíveis, referências de RSC precisam estar em
 * `uses`, e o grafo (somando TODAS as versões, porque o app pode misturá-las) não pode ter
 * ciclo. Devolve a lista de problemas (vazia = ok).
 */
export function validateCatalog(catalog: Catalog, isNew: (name: string, version: string) => boolean): string[] {
  const errors: string[] = [];
  const all = Object.entries(catalog);
  const edges: Record<string, string[]> = {};
  for (const [name, versions] of all) {
    const out = new Set<string>();
    for (const e of Object.values(versions)) {
      for (const ref of e.clientRefs ?? []) out.add(ref);
      for (const child of Object.keys(e.uses ?? {})) out.add(child);
      // versões já aceitas não mudam (e algumas são de antes das declarações): só contam no grafo
      if (!isNew(name, e.version)) continue;
      for (const [child, range] of Object.entries(e.uses ?? {})) {
        const fit = Object.values(catalog[child] ?? {}).filter((c) => satisfies(c.version, range));
        if (!fit.length) {
          errors.push(`${name}@${e.version} usa ${child} ${range}, mas nenhuma versão publicada de ${child} atende`);
          continue;
        }
        // só do app mobile (sem bundle web): basta UMA versão do filho na faixa ter bundle nativo — o app
        // escolhe entre as que têm (versões antigas, só web, continuam no histórico sem atrapalhar)
        if (e.native && !e.server && !e.client && !e.rsc) {
          if (!fit.some((c) => c.native)) {
            errors.push(`${name}@${e.version} (app mobile) usa ${child} ${range}, mas nenhuma versão dele nessa faixa tem bundle nativo`);
          }
          continue;
        }
        const needsClient = e.kind === "client" || Boolean(e.hydrate) || e.kind === "rsc";
        const bad = fit.find((c) => (e.kind !== "rsc" && !c.server) || (needsClient && !c.client));
        if (bad) errors.push(`${name}@${e.version} usa ${child}@${bad.version}, que não tem o bundle que ${name} precisa (servidor e cliente)`);
      }
      for (const ref of e.clientRefs ?? []) {
        if (!e.uses?.[ref]) errors.push(`${name}@${e.version} renderiza ${ref}, que não está no uses da versão`);
      }
      for (const [contract, req] of Object.entries(e.requires ?? {})) {
        const offered = all.some(([, vs]) => Object.values(vs).some((v) => v.provides?.[contract]?.version === req.version));
        if (!offered) errors.push(`${name}@${e.version} consome ${contract}@${req.version}, que nenhum componente oferece`);
      }
    }
    edges[name] = [...out];
  }
  const cycle = findCycle(edges);
  if (cycle) {
    errors.push(`dependência circular entre componentes: ${cycle.join(" → ")}. Um componente não pode renderizar (direta ou indiretamente) a si mesmo.`);
  }
  return errors;
}
