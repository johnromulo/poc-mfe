// Visual do banner. O traçado do "sinal" é mecânica visual, calculada no render (no servidor).
import { Badge } from "@poc/ui/components/badge";
import type { PromoBannerProps } from "../contracts.js";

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

// 2.4.0: redesign escuro — fundo do card com o traçado e o título no verde sinal (2.0–2.3: banner verde)
export function PromoBannerView({ title, subtitle, eyebrow }: PromoBannerProps) {
  return (
    <section
      aria-label={title}
      className="relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-xl border border-border bg-card px-[22px] text-foreground pt-10 pb-9 md:min-h-[340px] md:px-14 md:pt-[72px] md:pb-16"
    >
      <svg className="absolute inset-0 size-full" viewBox="0 0 1400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="stroke-signal/15">
          {GRID.map((x) => (
            <line key={x} x1={x} y1={0} x2={x} y2={420} />
          ))}
        </g>
        <path
          d={tracePath()}
          className="fill-none stroke-signal stroke-2"
        />
      </svg>
      {eyebrow ? (
        <Badge variant="muted" className="relative mb-5 gap-2 border-signal/40 bg-signal/10 font-mono font-normal text-signal">
          {/* 1.3.0: ponto "ao vivo" — sinal de que o conteúdo veio do registry em runtime */}
          <span aria-hidden="true" className="size-1.5 rounded-full bg-signal motion-safe:animate-pulse" />
          {eyebrow}
        </Badge>
      ) : null}
      <h1 className="relative m-0 max-w-[11ch] font-display text-[40px] leading-[0.95] font-bold tracking-[-0.035em] text-signal md:text-[clamp(44px,7.2vw,104px)]">
        {title}
      </h1>
      {subtitle ? <p className="relative mt-6 mb-0 max-w-[44ch] text-[17px] text-muted-foreground md:text-[19px]">{subtitle}</p> : null}
    </section>
  );
}
