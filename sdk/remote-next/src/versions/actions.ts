"use server";

import { revalidatePath, updateTag } from "next/cache";
import type { CacheProfile, LoadingMode, VersionPolicy } from "@poc/remote-runtime/server";
import { availableModes } from "../loading.js";
import { registry } from "../registry.js";
import { assertCanEdit, grantAccess, revokeAccess } from "./access.js";

/** Depois de trocar uma versão, nada pode continuar servindo a anterior. */
function invalidate() {
  // `CachedRemoteComponent` marca todo resultado com a tag "remote"
  updateTag("remote");
  revalidatePath("/", "layout");
}

/** Formulário de uma linha da tela: "sempre a mais recente" ou "fixar em X". */
export async function savePolicy(form: FormData): Promise<void> {
  await assertCanEdit();
  const name = String(form.get("name") ?? "");
  const intent = String(form.get("intent") ?? "save");
  let policy: VersionPolicy;
  if (intent === "update") {
    // atalho do aviso de divergência: fixa na mais recente publicada
    const m = await registry.getManifest();
    const latest = m.components[name]?.latest;
    if (!latest) throw new Error(`[remote] componente desconhecido: ${name}`);
    policy = { mode: "pinned", version: latest };
  } else if (form.get("mode") === "pinned") {
    policy = { mode: "pinned", version: String(form.get("version") ?? "") };
  } else {
    policy = { mode: "latest" };
  }
  await registry.setPolicy(name, policy);
  console.log(`[remote] versão de ${name} → ${policy.mode === "latest" ? "sempre a mais recente" : policy.version}`);
  invalidate();
}

/** Modo de carregamento do app inteiro (streaming / cache sob demanda / bloqueante). */
export async function saveLoading(form: FormData): Promise<void> {
  await assertCanEdit();
  const loading = String(form.get("loading") ?? "") as LoadingMode;
  if (!availableModes().includes(loading)) throw new Error(`[remote] modo indisponível neste app: ${loading}`);
  const life = form.get("cacheLife");
  await registry.setHostSettings({ loading, ...(life ? { cacheLife: String(life) as CacheProfile } : {}) });
  console.log(`[remote] carregamento dos componentes → ${loading}${loading === "cache" && life ? ` (${life})` : ""}`);
  updateTag("remote-settings");
  invalidate();
}

export type LoginState = { error: string | null };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const ok = await grantAccess(String(form.get("token") ?? ""));
  if (!ok) return { error: "Token inválido." };
  revalidatePath("/", "layout");
  return { error: null };
}

export async function logout(): Promise<void> {
  await revokeAccess();
  revalidatePath("/", "layout");
}
