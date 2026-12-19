// Island SEM hidratação: o registry renderiza o HTML e o browser não baixa JS nenhum.
// O traçado do "sinal" é calculado aqui, no servidor, uma vez por render.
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

export default function PromoBanner({ title, subtitle, eyebrow }: Props) {
  return (
    <section className="vv-promo-banner" aria-label={title}>
      <svg className="vv-promo-banner__trace" viewBox="0 0 1400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="vv-promo-banner__grid">
          {GRID.map((x) => (
            <line key={x} x1={x} y1={0} x2={x} y2={420} />
          ))}
        </g>
        <path d={tracePath()} />
      </svg>
      {eyebrow ? <p className="vv-promo-banner__eyebrow">{eyebrow}</p> : null}
      <h1 className="vv-promo-banner__title">{title}</h1>
      {subtitle ? <p className="vv-promo-banner__subtitle">{subtitle}</p> : null}
    </section>
  );
}
