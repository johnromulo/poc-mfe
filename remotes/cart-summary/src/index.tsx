"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { CircleCheck, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@poc/ui/components/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@poc/ui/components/card";
import { brl, mediaUrl, readCart, writeCart, EVT_CHANGE, type CartItem } from "@poc/commerce";

// Recebe os itens do SSR (cookie lido pela zona) e depois se mantém em sincronia no cliente.
type Props = { initialItems?: CartItem[] };

const SHIPPING_FREE_FROM = 299;

export default function CartSummary(props: Props) {
  return (
    <Root>
      <Summary {...props} />
    </Root>
  );
}

function Summary({ initialItems = [] }: Props) {
  const [items, setItems] = useState<CartItem[]>(initialItems);
  const [done, setDone] = useState<null | { count: number; total: number }>(null);

  useEffect(() => {
    setItems(readCart());
    const onChange = (e: Event) => setItems((e as CustomEvent<CartItem[]>).detail);
    window.addEventListener(EVT_CHANGE, onChange);
    return () => window.removeEventListener(EVT_CHANGE, onChange);
  }, []);

  const setQty = (id: string, qty: number) =>
    writeCart(readCart().map((i) => (i.id === id ? { ...i, qty } : i)).filter((i) => i.qty > 0));

  const count = items.reduce((n, i) => n + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = subtotal >= SHIPPING_FREE_FROM || subtotal === 0 ? 0 : 24.9;

  if (done) {
    return (
      <Card className="flex-row items-start gap-4 px-7 py-8 shadow-none" aria-live="polite">
        <CircleCheck className="size-10 shrink-0 stroke-[1.5]" aria-hidden="true" />
        <div>
          <CardTitle className="mb-1.5 font-display text-2xl tracking-[-0.01em]">Pedido confirmado</CardTitle>
          <CardDescription>
            {done.count} {done.count === 1 ? "item" : "itens"}, {brl(done.total)}. Simulação: nenhum pagamento foi feito.
          </CardDescription>
        </div>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="gap-0 px-7 py-8 shadow-none">
        <CardTitle className="mb-1.5 font-display text-2xl tracking-[-0.01em]">Seu carrinho está vazio</CardTitle>
        <CardDescription>Adicione produtos na vitrine; o carrinho vale para todas as zonas.</CardDescription>
        <Button asChild size="xl" className="mt-5 w-fit">
          <a href="/">Ver produtos</a>
        </Button>
      </Card>
    );
  }

  return (
    <Card className="gap-0 py-2 shadow-none">
      <CardHeader className="sr-only">
        <CardTitle>Itens</CardTitle>
      </CardHeader>
      <CardContent className="px-4 md:px-6">
        <ul className="m-0 list-none p-0">
          {items.map((i) => {
            const src = i.image ? mediaUrl(i.image) : "";
            return (
              <li
                key={i.id}
                className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 border-b py-4 md:grid-cols-[72px_minmax(0,1fr)_auto_110px] md:gap-[18px]"
              >
                {src ? (
                  <img className="size-14 rounded-[10px] bg-secondary object-cover md:size-[72px]" src={src} alt="" width={72} height={72} loading="lazy" decoding="async" />
                ) : (
                  <span className="size-14 rounded-[10px] bg-secondary md:size-[72px]" aria-hidden="true" />
                )}
                <div>
                  <p className="m-0 mb-0.5 font-semibold">{i.name}</p>
                  <p className="m-0 text-sm text-muted-foreground">{brl(i.price)} cada</p>
                </div>
                <div role="group" aria-label={`Quantidade de ${i.name}`} className="inline-flex items-center rounded-full border border-input">
                  <Button variant="ghost" size="icon-xl" onClick={() => setQty(i.id, i.qty - 1)} aria-label={i.qty === 1 ? `Remover ${i.name}` : `Diminuir ${i.name}`}>
                    {i.qty === 1 ? <Trash2 /> : <Minus />}
                  </Button>
                  <span className="min-w-[22px] text-center font-semibold tabular-nums">{i.qty}</span>
                  <Button variant="ghost" size="icon-xl" onClick={() => setQty(i.id, i.qty + 1)} aria-label={`Aumentar ${i.name}`} disabled={i.qty >= 9}>
                    <Plus />
                  </Button>
                </div>
                <p className="col-span-2 col-start-2 m-0 font-semibold tabular-nums md:col-span-1 md:col-start-auto md:text-right">{brl(i.price * i.qty)}</p>
              </li>
            );
          })}
        </ul>
        <dl className="my-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">
            Subtotal ({count} {count === 1 ? "item" : "itens"})
          </dt>
          <dd className="m-0 text-right tabular-nums">{brl(subtotal)}</dd>
          <dt className="text-muted-foreground">Frete</dt>
          <dd className="m-0 text-right tabular-nums">{shipping ? brl(shipping) : "grátis"}</dd>
          <dt className="border-t pt-3 font-display text-2xl font-semibold">Total</dt>
          <dd className="m-0 border-t pt-3 text-right font-display text-2xl font-semibold tabular-nums" data-total>
            {brl(subtotal + shipping)}
          </dd>
        </dl>
      </CardContent>
      <CardFooter className="flex-col gap-3 px-4 pb-4 md:px-6 md:pb-6">
        <Button
          size="xl"
          className="h-[52px] w-full text-base"
          onClick={() => {
            setDone({ count, total: subtotal + shipping });
            writeCart([]);
          }}
        >
          Finalizar pedido
        </Button>
        {shipping ? <p className="m-0 text-center text-sm text-muted-foreground">Frete grátis a partir de {brl(SHIPPING_FREE_FROM)}.</p> : null}
      </CardFooter>
    </Card>
  );
}

// Raiz do componente para o isolamento de CSS (@scope no registry). `display: contents`:
// não gera caixa, então não muda o layout de quem hospeda.
function Root({ children }: { children: ReactNode }) {
  return (
    <div data-remote-root="cart-summary" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
