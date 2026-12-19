"use client";

import { useEffect, useState } from "react";
import { brl, mediaUrl, readCart, writeCart, EVT_CHANGE, type CartItem } from "@poc/commerce";

// Recebe os itens do SSR (cookie lido pela zona) e depois se mantém em sincronia no cliente.
type Props = { initialItems?: CartItem[] };

const SHIPPING_FREE_FROM = 299;

export default function CartSummary({ initialItems = [] }: Props) {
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
      <section className="vv-cart-summary vv-cart-summary--done" aria-live="polite">
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M12 20.5l5.5 5L28 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <h3 className="vv-cart-summary__title">Pedido confirmado</h3>
          <p className="vv-cart-summary__muted">
            {done.count} {done.count === 1 ? "item" : "itens"}, {brl(done.total)}. Simulação: nenhum pagamento foi feito.
          </p>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="vv-cart-summary vv-cart-summary--empty">
        <h3 className="vv-cart-summary__title">Seu carrinho está vazio</h3>
        <p className="vv-cart-summary__muted">Adicione produtos na vitrine; o carrinho vale para todas as zonas.</p>
        <a className="vv-cart-summary__link" href="/">
          Ver produtos
        </a>
      </section>
    );
  }

  return (
    <section className="vv-cart-summary">
      <ul className="vv-cart-summary__list">
        {items.map((i) => {
          const src = i.image ? mediaUrl(i.image) : "";
          return (
            <li key={i.id} className="vv-cart-summary__row">
              {src ? (
                <img className="vv-cart-summary__thumb" src={src} alt="" width={72} height={72} loading="lazy" decoding="async" />
              ) : (
                <span className="vv-cart-summary__thumb" aria-hidden="true" />
              )}
              <div className="vv-cart-summary__info">
                <p className="vv-cart-summary__name">{i.name}</p>
                <p className="vv-cart-summary__muted">{brl(i.price)} cada</p>
              </div>
              <div className="vv-cart-summary__qty" role="group" aria-label={`Quantidade de ${i.name}`}>
                <button type="button" className="vv-cart-summary__step" onClick={() => setQty(i.id, i.qty - 1)} aria-label={i.qty === 1 ? `Remover ${i.name}` : `Diminuir ${i.name}`}>
                  −
                </button>
                <span className="vv-cart-summary__count">{i.qty}</span>
                <button type="button" className="vv-cart-summary__step" onClick={() => setQty(i.id, i.qty + 1)} aria-label={`Aumentar ${i.name}`} disabled={i.qty >= 9}>
                  +
                </button>
              </div>
              <p className="vv-cart-summary__line">{brl(i.price * i.qty)}</p>
            </li>
          );
        })}
      </ul>
      <dl className="vv-cart-summary__totals">
        <dt>Subtotal ({count} {count === 1 ? "item" : "itens"})</dt>
        <dd>{brl(subtotal)}</dd>
        <dt>Frete</dt>
        <dd>{shipping ? brl(shipping) : "grátis"}</dd>
        <dt className="vv-cart-summary__total">Total</dt>
        <dd className="vv-cart-summary__total" data-total>
          {brl(subtotal + shipping)}
        </dd>
      </dl>
      <button
        type="button"
        className="vv-cart-summary__checkout"
        onClick={() => {
          setDone({ count, total: subtotal + shipping });
          writeCart([]);
        }}
      >
        Finalizar pedido
      </button>
      {shipping ? (
        <p className="vv-cart-summary__muted vv-cart-summary__hint">Frete grátis a partir de {brl(SHIPPING_FREE_FROM)}.</p>
      ) : null}
    </section>
  );
}
