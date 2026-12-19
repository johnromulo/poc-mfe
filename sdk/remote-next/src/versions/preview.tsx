"use server";

import type { ReactNode } from "react";
import { registry } from "../registry.js";
import { renderRemote } from "../RemoteComponent.js";
import { assertCanEdit } from "./access.js";

/**
 * Prévia de uma versão publicada, com as props de exemplo que o time do componente declarou
 * (`mfe.preview`). Não muda a escolha do app nem conta como uso. Devolve a árvore React pronta
 * (ilha sem hidratação, árvore RSC, ou referência de cliente).
 */
export async function previewVersion(name: string, version: string): Promise<ReactNode> {
  await assertCanEdit();
  const record = (await registry.getManifest()).components[name];
  if (!record?.versions[version]) throw new Error(`[remote] ${name}@${version} não foi publicada`);
  return renderRemote({
    name,
    version,
    preview: true,
    props: record.preview?.props ?? {},
    fallback: <p className="rv-preview-error">Não foi possível renderizar {name}@{version}.</p>,
  });
}
