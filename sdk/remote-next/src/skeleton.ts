import "server-only";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { registry } from "./registry.js";

// Cache LOCAL dos esqueletos de carregamento que cada componente publica (mfe.skeleton).
// Baixado uma vez por versão (pelo hub, com SRI) e guardado dentro do projeto:
//   .remote/skeletons/<nome>@<versão>.json
// Na hora de renderizar, o app lê daqui — sem ir à rede, então o esqueleto entra na casca da
// página na hora e reserva o espaço do componente (sem CLS). Versão nova → arquivo novo.
const DIR = process.env.REMOTE_SKELETONS_DIR ?? path.join(process.cwd(), ".remote", "skeletons");
const memory = new Map<string, string | null>();

const sri = (buf: Buffer) => "sha384-" + createHash("sha384").update(buf).digest("base64");
const fileOf = (name: string, version: string) => path.join(DIR, `${name}@${version}.json`);

/** HTML do esqueleto da versão que este app usa do componente (null: o componente não publica um). */
export async function skeletonFor(name: string, o: { version?: string } = {}): Promise<{ html: string; version: string } | null> {
  let res;
  try {
    res = await registry.resolve(name, o);
  } catch {
    return null; // registry fora ou componente desconhecido: sem esqueleto (o fallback do slot vale)
  }
  const { entry, version } = res;
  const key = `${name}@${version}`;
  if (memory.has(key)) {
    const html = memory.get(key)!;
    return html === null ? null : { html, version };
  }
  const art = entry.skeleton;
  if (!art) {
    memory.set(key, null);
    return null;
  }
  const file = fileOf(name, version);
  let buf: Buffer | null = null;
  if (existsSync(file)) {
    buf = await readFile(file);
    if (sri(buf) !== art.integrity) buf = null; // arquivo local adulterado ou de outra publicação
  }
  if (!buf) {
    buf = await download(art.url, art.integrity).catch((e: Error) => {
      console.warn(`[remote] esqueleto de ${key} indisponível: ${e.message}`);
      return null;
    });
    if (!buf) return null;
    mkdirSync(DIR, { recursive: true });
    await writeFile(file, buf);
  }
  const { html } = JSON.parse(buf.toString("utf8")) as { html: string };
  // mesmo vindo assinado e com SRI: esqueleto é só marcação, nunca script
  if (typeof html !== "string" || /<script|\son[a-z]+=/i.test(html)) {
    memory.set(key, null);
    return null;
  }
  memory.set(key, html);
  return { html, version };
}

async function download(url: string, integrity: string): Promise<Buffer> {
  const allowed = new URL(process.env.REMOTE_REGISTRY_URL!).origin;
  if (new URL(url).origin !== allowed) throw new Error(`origem não permitida: ${url}`);
  const r = await fetch(url, { signal: AbortSignal.timeout(3_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (sri(buf) !== integrity) throw new Error("hash não confere");
  return buf;
}

/** Baixa já os esqueletos de componentes que acabaram de ganhar versão (webhook de publicação). */
export async function prefetchSkeletons(names: string[]) {
  await Promise.all(names.map((n) => skeletonFor(n).catch(() => null)));
}
