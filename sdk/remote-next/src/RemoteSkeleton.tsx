import { registry } from "./registry.js";
import { skeletonFor } from "./skeleton.js";
import { Styles } from "./RemoteComponent.js";

/**
 * Esqueleto de carregamento publicado pelo próprio componente, lido do cache local do app.
 * Vai dentro da raiz do componente (data-remote-root) para o CSS isolado dele valer, e com o
 * mesmo CSS do componente — que, quando o componente chegar, já está carregado.
 */
export async function RemoteSkeleton({ name }: { name: string }) {
  const skel = await skeletonFor(name);
  if (!skel) return null;
  const sheets = await registry.stylesFor(name).catch(() => []);
  return (
    <>
      <Styles sheets={sheets} />
      <div
        data-remote-root={name}
        data-remote-skeleton={skel.version}
        aria-busy="true"
        aria-label={`Carregando ${name}`}
        style={{ display: "contents" }}
        dangerouslySetInnerHTML={{ __html: skel.html }}
      />
    </>
  );
}
