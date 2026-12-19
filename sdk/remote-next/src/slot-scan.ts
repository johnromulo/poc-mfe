// Lê os <RemoteSlot> do código do app (pasta app/) para a tela de configuração mostrar onde cada
// componente é usado e em que modo. Roda no next.config (build e start), não no browser.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SlotUsage } from "./loading.js";

/** Rota da página a partir do arquivo (app/pedidos/page.tsx → /pedidos; grupos (x) somem). */
function routeOf(rel: string, basePath: string): string {
  const parts = rel.split(path.sep).slice(0, -1).filter((p) => !/^\(.*\)$/.test(p) && !p.startsWith("@"));
  const file = path.basename(rel).replace(/\.[jt]sx?$/, "");
  const route = `${basePath}/${parts.join("/")}`.replace(/\/+/g, "/").replace(/(.)\/$/, "$1");
  return file === "page" ? route : `${route} (${file})`;
}

/**
 * Abertura do elemento: de `<RemoteSlot` até o `>` que a fecha. Aspas só contam fora das chaves
 * (valores de atributo); dentro das chaves só as próprias chaves contam (o texto de um JSX de
 * fallback pode ter apóstrofo).
 */
function openingTag(src: string, start: number): string {
  let depth = 0;
  let inAttr = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i]!;
    if (depth === 0 && ch === '"') inAttr = !inAttr;
    if (inAttr) continue;
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === ">" && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const flag = (tag: string, name: string) => new RegExp(`\\s${name}(\\s|=\\{true\\}|/?>)`).test(tag);

export function scanSlots(appDir: string, basePath = ""): SlotUsage[] {
  const root = path.join(appDir, "app");
  if (!existsSync(root)) return [];
  const out: SlotUsage[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name)) {
        const src = readFileSync(p, "utf8");
        for (const m of src.matchAll(/<RemoteSlot\b/g)) {
          const tag = openingTag(src, m.index);
          const name = attr(tag, "name");
          if (!name) continue;
          const rel = path.relative(root, p);
          const load = attr(tag, "load") as SlotUsage["load"];
          const revalidate = attr(tag, "revalidate") as SlotUsage["revalidate"];
          const place = attr(tag, "place");
          out.push({
            file: ["app", ...rel.split(path.sep)].join("/"), // igual em qualquer sistema
            line: src.slice(0, m.index).split("\n").length,
            route: routeOf(rel, basePath),
            name,
            ...(place ? { place } : {}),
            ...(load ? { load } : {}),
            ...(revalidate ? { revalidate } : {}),
            ...(flag(tag, "perRequest") ? { perRequest: true } : {}),
          });
        }
      }
    }
  };
  walk(root);
  return out.sort((a, b) => a.route.localeCompare(b.route) || a.line - b.line);
}
