// Island SEM hidratação: o registry renderiza o HTML e o browser não baixa JS nenhum.
// O traçado do "sinal" é calculado aqui, no servidor, uma vez por render.
import type { ReactNode } from "react";
import { Badge } from "@poc/ui/components/badge";

type Props = { title: string; subtitle?: string; eyebrow?: string };

function tracePath() {
  let d = "M0 200";
  for (let x = 0; x <= 1400; x += 10) {
    const env = Math.exp(-Math.pow((x - 980) / 170, 2));
    const y = 200 + Math.sin(x / 9) * 70 * env + Math.sin(x / 31) * 6;
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d;
}

const GRID = Array.from({ length: 13 }, (_, i) => (i + 1) * 100);

// 2.0.0: redesign — banner em verde sinal com traçado escuro (antes: cinza escuro)
export default function PromoBanner({ title, subtitle, eyebrow }: Props) {
  return (
    <Root>
      <section
        aria-label={title}
        className="relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-xl border border-transparent bg-signal px-[22px] text-signal-ink pt-10 pb-9 md:min-h-[340px] md:px-14 md:pt-[72px] md:pb-16"
      >
        <svg className="absolute inset-0 size-full" viewBox="0 0 1400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g className="stroke-signal-ink/15">
            {GRID.map((x) => (
              <line key={x} x1={x} y1={0} x2={x} y2={420} />
            ))}
          </g>
          <path
            d={tracePath()}
            className="fill-none stroke-signal-ink stroke-2"
          />
        </svg>
        {eyebrow ? (
          <Badge variant="muted" className="relative mb-5 gap-2 border-signal-ink/30 bg-signal-ink/10 font-mono font-normal text-signal-ink">
            {/* 1.3.0: ponto "ao vivo" — sinal de que o conteúdo veio do registry em runtime */}
            <span aria-hidden="true" className="size-1.5 rounded-full bg-signal-ink motion-safe:animate-pulse" />
            {eyebrow}
          </Badge>
        ) : null}
        <h1 className="relative m-0 max-w-[11ch] font-display text-[40px] leading-[0.95] font-bold tracking-[-0.035em] md:text-[clamp(44px,7.2vw,104px)]">
          {title}
        </h1>
        {subtitle ? <p className="relative mt-6 mb-0 max-w-[44ch] text-[17px] text-signal-ink/75 md:text-[19px]">{subtitle}</p> : null}
      </section>
    </Root>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="promo-banner" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
