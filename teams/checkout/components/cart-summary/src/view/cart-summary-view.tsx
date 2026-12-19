// Visual puro do resumo do carrinho: recebe itens, totais e callbacks; não lê cookie, não
// calcula frete, não conhece o registry. Outro time pode usar esta view com a própria regra.
import { CircleCheck, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@poc/ui/components/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@poc/ui/components/card";
import { brl } from "@poc/commerce";
import type { CartItem, CartTotals } from "../contracts.js";
import { CART_COPY } from "../core/copy.js";

export type CartSummaryViewItem = CartItem & { readonly imageSrc: string };

export type CartSummaryViewProps = {
  items: readonly CartSummaryViewItem[];
  totals: CartTotals;
  maxQty: number;
  /** quanto custa o frete grátis (texto de rodapé quando ainda não tem) */
  freeShippingFrom: number;
  /** pedido finalizado: mostra a confirmação no lugar da lista */
  confirmed?: { count: number; total: number } | null;
  emptyHref?: string;
  onQuantityChange: (id: string, qty: number) => void;
  onCheckout: () => void;
};

export function CartSummaryView({
  items,
  totals,
  maxQty,
  freeShippingFrom,
  confirmed,
  emptyHref = "/",
  onQuantityChange,
  onCheckout,
}: CartSummaryViewProps) {
  if (confirmed) {
    return (
      <Card className="flex-row items-start gap-4 px-7 py-8 shadow-none" aria-live="polite">
        <CircleCheck className="size-10 shrink-0 stroke-[1.5]" aria-hidden="true" />
        <div>
          <CardTitle className="mb-1.5 font-display text-2xl tracking-[-0.01em]">{CART_COPY.confirmedTitle}</CardTitle>
          <CardDescription>{CART_COPY.confirmedBody(CART_COPY.items(confirmed.count), brl(confirmed.total))}</CardDescription>
        </div>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="gap-0 px-7 py-8 shadow-none">
        <CardTitle className="mb-1.5 font-display text-2xl tracking-[-0.01em]">{CART_COPY.emptyTitle}</CardTitle>
        <CardDescription>{CART_COPY.emptyBody}</CardDescription>
        <Button asChild size="xl" className="mt-5 w-fit">
          <a href={emptyHref}>{CART_COPY.emptyCta}</a>
        </Button>
      </Card>
    );
  }

  return (
    <Card className="gap-0 py-2 shadow-none">
      <CardHeader className="sr-only">
        <CardTitle>{CART_COPY.listTitle}</CardTitle>
      </CardHeader>
      <CardContent className="px-4 md:px-6">
        <ul className="m-0 list-none p-0">
          {items.map((i) => (
            <li
              key={i.id}
              className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 border-b py-4 md:grid-cols-[72px_minmax(0,1fr)_auto_110px] md:gap-[18px]"
            >
              {i.imageSrc ? (
                <img className="size-14 rounded-[10px] bg-secondary object-cover md:size-[72px]" src={i.imageSrc} alt="" width={72} height={72} loading="lazy" decoding="async" />
              ) : (
                <span className="size-14 rounded-[10px] bg-secondary md:size-[72px]" aria-hidden="true" />
              )}
              <div>
                <p className="m-0 mb-0.5 font-semibold">{i.name}</p>
                <p className="m-0 text-sm text-muted-foreground">{CART_COPY.each(brl(i.price))}</p>
              </div>
              <div role="group" aria-label={CART_COPY.quantityOf(i.name)} className="inline-flex items-center rounded-full border border-input">
                <Button
                  variant="ghost"
                  size="icon-xl"
                  onClick={() => onQuantityChange(i.id, i.qty - 1)}
                  aria-label={i.qty === 1 ? CART_COPY.remove(i.name) : CART_COPY.decrease(i.name)}
                >
                  {i.qty === 1 ? <Trash2 /> : <Minus />}
                </Button>
                <span className="min-w-[22px] text-center font-semibold tabular-nums">{i.qty}</span>
                <Button variant="ghost" size="icon-xl" onClick={() => onQuantityChange(i.id, i.qty + 1)} aria-label={CART_COPY.increase(i.name)} disabled={i.qty >= maxQty}>
                  <Plus />
                </Button>
              </div>
              <p className="col-span-2 col-start-2 m-0 font-semibold tabular-nums md:col-span-1 md:col-start-auto md:text-right">{brl(i.price * i.qty)}</p>
            </li>
          ))}
        </ul>
        <dl className="my-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">{CART_COPY.subtotal(totals.count)}</dt>
          <dd className="m-0 text-right tabular-nums">{brl(totals.subtotal)}</dd>
          <dt className="text-muted-foreground">{CART_COPY.shipping}</dt>
          <dd className="m-0 text-right tabular-nums">{totals.shipping ? brl(totals.shipping) : CART_COPY.free}</dd>
          <dt className="border-t pt-3 font-display text-2xl font-semibold">{CART_COPY.total}</dt>
          <dd className="m-0 border-t pt-3 text-right font-display text-2xl font-semibold tabular-nums" data-total>
            {brl(totals.total)}
          </dd>
        </dl>
      </CardContent>
      <CardFooter className="flex-col gap-3 px-4 pb-4 md:px-6 md:pb-6">
        <Button size="xl" className="h-[52px] w-full text-base" onClick={onCheckout}>
          {CART_COPY.checkout}
        </Button>
        {totals.shipping ? <p className="m-0 text-center text-sm text-muted-foreground">{CART_COPY.freeShippingFrom(brl(freeShippingFrom))}</p> : null}
      </CardFooter>
    </Card>
  );
}
