// shadcn/ui (new-york v4) — Popover sobre o popover NATIVO do HTML (atributos popover/popovertarget),
// não sobre Radix: o Radix precisa de react-dom (portal), que não está no shared scope dos
// componentes remotos. De quebra abre sem JavaScript (antes da hidratação, ou com JS desligado)
// e fecha com Esc e clique fora pelo próprio navegador.
// Posição: CSS anchor positioning (embaixo do gatilho, alinhado à direita ou à esquerda); onde o
// navegador não suporta, fica fixo no canto superior.
"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "../../lib/utils.js";

type AnchorStyle = React.CSSProperties & { anchorName?: string; positionAnchor?: string };

type PopoverHandle = { readonly id: string; readonly anchor: string };

/** Ids estáveis entre SSR e hidratação: um para o popover, outro para a âncora CSS. */
function usePopover(): PopoverHandle {
  const key = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return { id: `popover-${key}`, anchor: `--popover-${key}` };
}

function PopoverTrigger({
  handle,
  asChild = false,
  style,
  ...props
}: React.ComponentProps<"button"> & { handle: PopoverHandle; asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="popover-trigger"
      type="button"
      popoverTarget={handle.id}
      style={{ ...style, anchorName: handle.anchor } as AnchorStyle}
      {...props}
    />
  );
}

function PopoverContent({
  handle,
  align = "end",
  className,
  style,
  ...props
}: React.ComponentProps<"div"> & { handle: PopoverHandle; align?: "start" | "end" }) {
  return (
    <div
      id={handle.id}
      popover="auto"
      data-slot="popover-content"
      data-align={align}
      className={cn(
        "z-50 m-0 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden",
        // embaixo do gatilho; sem anchor positioning, canto superior
        "inset-auto mt-2 not-supports-[position-area:bottom]:top-16 not-supports-[position-area:bottom]:right-4",
        align === "end" ? "[position-area:bottom_span-left]" : "[position-area:bottom_span-right]",
        "[position-try-fallbacks:flip-inline]",
        className,
      )}
      style={{ ...style, positionAnchor: handle.anchor } as AnchorStyle}
      {...props}
    />
  );
}

export { usePopover, PopoverTrigger, PopoverContent, type PopoverHandle };
