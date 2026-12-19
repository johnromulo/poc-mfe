import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { buttonVariants } from "../ui/button.js";
import { Badge } from "../ui/badge.js";

/** página atual; "admin" = telas do motor (nenhum item do menu fica marcado) */
export type Zone = "home" | "lab" | "checkout" | "pedidos" | "admin";

/** Container das zonas (o Raio-X usa `.host-wrap` para achar a margem do conteúdo). */
export function Wrap({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("host-wrap mx-auto w-full max-w-[1280px] px-4 md:px-12", className)}>{children}</div>;
}

function BrandMark() {
  return (
    <svg className="size-6 md:size-7" viewBox="0 0 28 28" aria-hidden="true">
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

const ZONE_LABEL: Record<Exclude<Zone, "admin">, string> = { home: "shell-home", lab: "shell-home", checkout: "shell-checkout", pedidos: "shell-pedidos" };

function NavLink({ href, current, className, children }: { href: string; current: boolean; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        buttonVariants({ variant: "ghost", size: "xl" }),
        "host-dim px-3 font-medium text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground md:px-4",
        className,
      )}
    >
      {children}
    </a>
  );
}

/**
 * Cabeçalho comum às zonas. Navegação entre zonas usa <a> (navegação "dura": cada zona é
 * outro app Next). `cart` é o slot do microcomponente remoto cart-badge.
 */
export function SiteHeader({ zone, cart, host }: { zone: Zone; cart: ReactNode; /** micro front-end que serviu a página (padrão: pela zona) */ host?: string }) {
  return (
    <header
      className="host-header sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md transition-colors"
      data-xray-fixed
    >
      <Wrap className="flex h-16 items-center justify-between gap-4 md:h-[72px]">
        <a className="host-dim flex items-center gap-3 font-display text-[19px] font-bold tracking-tight whitespace-nowrap md:text-[22px]" href="/" aria-label="Vitrine Viva, início">
          <BrandMark />
          Vitrine Viva
          <Badge variant="muted" className="hidden font-mono font-normal md:inline-flex" title="micro front-end que serviu esta página">
            {host ?? (zone === "admin" ? "" : ZONE_LABEL[zone])}
          </Badge>
        </a>
        <nav aria-label="Principal">
          <ul className="flex items-center gap-1">
            <li className="hidden sm:block">
              <NavLink href="/" current={zone === "home"}>
                Início
              </NavLink>
            </li>
            <li>
              <NavLink href="/lab" current={zone === "lab"}>
                Laboratório
              </NavLink>
            </li>
            <li className="hidden sm:block">
              <NavLink href="/pedidos" current={zone === "pedidos"}>
                Meus pedidos
              </NavLink>
            </li>
            <li className="ml-1 md:ml-2">{cart}</li>
          </ul>
        </nav>
      </Wrap>
    </header>
  );
}

/** `versionsHref`: link para a tela de versões dos componentes deste micro front-end. */
export function SiteFooter({ versionsHref }: { versionsHref?: string }) {
  return (
    <footer className="mt-24 border-t pt-8 pb-32 text-sm text-faint">
      <Wrap className="host-dim space-y-1.5">
        <p>Vitrine Viva é uma loja fictícia, feita para demonstrar microcomponentes entregues em runtime.</p>
        <p>Fotos: Wikimedia Commons, com autores e licenças em design/assets/CREDITS.md.</p>
        {versionsHref ? (
          <p>
            <a className="underline decoration-input underline-offset-4 hover:text-foreground" href={versionsHref}>
              Versões dos componentes deste app
            </a>
          </p>
        ) : null}
      </Wrap>
    </footer>
  );
}

/** Título de seção do host (esmaece no Raio-X: o foco vira o que veio do registry). */
export function SectionHead({
  as: Tag = "h2",
  id,
  title,
  children,
  className,
}: {
  as?: "h1" | "h2" | "h3";
  id?: string;
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const size =
    Tag === "h1"
      ? "text-[34px] md:text-5xl leading-none tracking-[-0.03em] font-bold"
      : Tag === "h2"
        ? "text-[27px] md:text-[34px] leading-tight tracking-[-0.02em] font-semibold"
        : "text-2xl tracking-[-0.01em] font-semibold";
  return (
    <div className={cn("host-dim mb-7", className)}>
      <Tag id={id} className={cn("m-0 font-display", size)}>
        {title}
      </Tag>
      {children ? (
        <p className="mt-2.5 max-w-[62ch] text-muted-foreground [&_code]:font-mono [&_code]:text-[0.9em] [&_code]:text-foreground [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </p>
      ) : null}
    </div>
  );
}

/** Fallback do host quando um componente remoto não pode ser carregado. */
export function RemoteFallback({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="flex items-center gap-3.5 rounded-xl border border-dashed border-input px-6 py-5 text-sm text-muted-foreground">
      <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
      {children}
    </div>
  );
}

/** Reserva o espaço do badge enquanto o cart-badge remoto chega (sem layout shift). */
export function CartPlaceholder() {
  return <span className="inline-block h-11 w-[132px]" aria-hidden="true" />;
}
