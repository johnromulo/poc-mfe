"use client";

import { Suspense, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { previewVersion } from "./preview.js";

type Props = {
  name: string;
  /** versão em uso pelo app (a prévia inicial, renderizada no servidor) */
  current: string;
  latest: string;
  width?: number;
  children: ReactNode;
};

/**
 * Acompanha o formulário de versão da mesma linha: ao escolher outra versão (ou "sempre a mais
 * recente"), busca a prévia dela no servidor, antes de salvar.
 */
export function VersionPreview({ name, current, latest, width, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(current);
  const [node, setNode] = useState<ReactNode | null>(null); // null = prévia inicial (children)
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const shownRef = useRef(current);
  const lastRequest = useRef(0);

  useEffect(() => {
    const form = ref.current?.closest(".rv-row")?.querySelector<HTMLFormElement>("form.rv-policy");
    if (!form) return;

    const show = (version: string) => {
      if (version === shownRef.current) return;
      shownRef.current = version;
      const id = ++lastRequest.current;
      setError(null);
      if (version === current) {
        startTransition(() => {
          setNode(null);
          setShown(version);
        });
        return;
      }
      startTransition(async () => {
        try {
          const tree = await previewVersion(name, version);
          if (id !== lastRequest.current) return; // chegou uma escolha mais nova no meio do caminho
          // Depois de um `await`, o React 19 não considera mais a atualização parte da transição:
          // sem este startTransition ela seria urgente, o CSS novo do componente (<link precedence>)
          // suspenderia a página inteira (todo o conteúdo some por um instante e o scroll se perde).
          // Como transição, a prévia antiga fica na tela até a nova estar pronta, CSS incluído.
          startTransition(() => {
            setNode(tree);
            setShown(version);
          });
        } catch {
          if (id !== lastRequest.current) return;
          shownRef.current = ""; // permite tentar de novo a mesma versão
          // causas comuns: o app foi recompilado depois que esta página abriu (as ações do servidor mudam
          // de id) ou a sessão de administração expirou
          startTransition(() => setError(`Não foi possível carregar a prévia da ${version}. Recarregue a página (o app pode ter sido atualizado ou a sessão expirou).`));
        }
      });
    };

    const onChange = () => {
      const data = new FormData(form);
      show(data.get("mode") === "pinned" ? String(data.get("version") ?? latest) : latest);
    };
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, [name, current, latest]);

  const unsaved = shown !== current;
  return (
    <section ref={ref} className="rv-preview" aria-label={`Prévia de ${name}`} aria-busy={pending || undefined}>
      <header className="rv-preview-bar">
        <span>
          Prévia <b>{shown}</b>
          {shown === latest ? <span className="rv-preview-note"> mais recente</span> : null}
        </span>
        <span className="rv-preview-state" aria-live="polite">
          {pending ? "carregando…" : unsaved ? "ainda não salva: clique em Salvar para usar no app" : "em uso no app"}
        </span>
      </header>
      <div className="rv-stage" data-pending={pending || undefined}>
        <div className="rv-stage-inner" style={width ? { maxWidth: width } : undefined}>
          {/* fronteira própria: qualquer espera da prévia fica dentro desta caixa, nunca na página */}
          <Suspense fallback={<div className="rv-preview-loading">carregando prévia…</div>}>
            {error ? <p className="rv-preview-error">{error}</p> : (node ?? children)}
          </Suspense>
        </div>
      </div>
    </section>
  );
}
