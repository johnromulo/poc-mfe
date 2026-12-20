// Detecção automática dos componentes que um componente renderiza (`uses`), usada na publicação.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Detecção automática do `uses`: lê o JS compilado que ENTROU no bundle (o mesmo que o app executa) e
 * acha cada `<Remote name="...">` de @poc/remote-api — o time não precisa mapear nada à mão. Nome
 * dinâmico (`name={x}`) não dá para saber na publicação: aí o time declara em mfe.uses.
 */
export function detectRemoteUses(files: readonly string[], base = process.cwd()): { names: Set<string>; dynamic: string[] } {
  const names = new Set<string>();
  const dynamic: string[] = [];
  for (const file of files) {
    if (!/\.m?js$/.test(file) || !existsSync(file)) continue;
    const src = readFileSync(file, "utf8");
    const imp = /import\s*\{([^}]*)\}\s*from\s*["']@poc\/remote-api["']/.exec(src);
    const binding = imp && /(?:^|,)\s*Remote(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*(?=,|$)/.exec(imp[1]!);
    if (!binding) continue;
    const id = binding[1] ?? "Remote";
    // JSX compilado: _jsx(Remote, { name: "x", ... }) · jsx/jsxs/jsxDEV/createElement
    const call = new RegExp(`(?:\\b_?jsxs?|\\bjsxDEV|\\bcreateElement)\\(\\s*${id.replace(/\$/g, "\\$")}\\s*,\\s*\\{`, "g");
    for (const m of src.matchAll(call)) {
      const name = topLevelName(src, m.index! + m[0].length);
      if (name) names.add(name);
      else dynamic.push(path.relative(base, file));
    }
  }
  return { names, dynamic };
}

/** Valor literal da propriedade `name` no nível de cima do objeto que começa em `start` (após o `{`). */
function topLevelName(src: string, start: number): string | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{" || ch === "(" || ch === "[") depth++;
    else if (ch === "}" || ch === ")" || ch === "]") {
      if (depth === 0) return null;
      depth--;
    } else if (depth === 0 && /[\s,{]/.test(src[i - 1] ?? " ") && src.startsWith("name:", i)) {
      const lit = /^name:\s*(["'])([a-z0-9-]+)\1\s*[,}]/.exec(src.slice(i, i + 120));
      return lit ? lit[2]! : null;
    }
  }
  return null;
}
