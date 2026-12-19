import type { ReactNode } from "react";

export type Zone = "home" | "lab" | "checkout";

function BrandMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M5 15.5h4l2.2-6 3.6 11 2.4-7 1.4 2H23"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ZONE_LABEL: Record<Zone, string> = { home: "shell-home", lab: "shell-home", checkout: "shell-checkout" };

/**
 * Cabeçalho comum às zonas. Navegação entre zonas usa <a> (navegação "dura": cada zona é
 * outro app Next). `cart` é o slot do microcomponente remoto cart-badge.
 */
export function SiteHeader({ zone, cart }: { zone: Zone; cart: ReactNode }) {
  return (
    <header className="host-header" data-xray-fixed>
      <div className="host-wrap host-header__inner">
        <a className="host-brand host-dim" href="/" aria-label="Vitrine Viva, início">
          <BrandMark />
          Vitrine Viva
          <span className="host-brand__zone" title="micro front-end que serviu esta página">
            {ZONE_LABEL[zone]}
          </span>
        </a>
        <nav aria-label="Principal">
          <ul className="host-nav">
            <li className="host-nav__home">
              <a className="host-nav__link host-dim" href="/" aria-current={zone === "home" ? "page" : undefined}>
                Início
              </a>
            </li>
            <li>
              <a className="host-nav__link host-dim" href="/lab" aria-current={zone === "lab" ? "page" : undefined}>
                Laboratório
              </a>
            </li>
            <li className="host-nav__cart">{cart}</li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="host-footer">
      <div className="host-wrap host-dim">
        <p>Vitrine Viva é uma loja fictícia, feita para demonstrar microcomponentes entregues em runtime.</p>
        <p>Fotos: Wikimedia Commons, com autores e licenças em design/assets/CREDITS.md.</p>
      </div>
    </footer>
  );
}

/** Fallback do host quando um componente remoto não pode ser carregado. */
export function RemoteFallback({ children }: { children: ReactNode }) {
  return (
    <div className="host-fallback" role="note">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 5.5v5.5M10 13.6v.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {children}
    </div>
  );
}

/** Reserva o espaço do badge enquanto o cart-badge remoto chega (sem layout shift). */
export function CartPlaceholder() {
  return <span className="host-placeholder" aria-hidden="true" />;
}
