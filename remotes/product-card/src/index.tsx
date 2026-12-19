"use client";

import { useEffect, useRef, useState } from "react";
import { addToCart, brl, mediaUrl } from "@poc/commerce";

// `image` é a chave da foto no CDN do registry (ex.: "tenis-runner.jpg").
type Props = { id: string; name: string; price: number; image?: string; compact?: boolean; soldOut?: boolean };

export default function ProductCard({ id, name, price, image, compact, soldOut }: Props) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function add() {
    addToCart({ id, name, price, qty, image });
    setAdded(true);
    setQty(1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1400);
  }

  const src = image ? mediaUrl(image) : "";
  return (
    <article
      className={`vv-product-card${compact ? " vv-product-card--compact" : ""}${soldOut ? " vv-product-card--out" : ""}`}
      data-product={id}
    >
      <div className="vv-product-card__stage">
        {src ? (
          <img className="vv-product-card__photo" src={src} alt={name} width={400} height={300} loading="lazy" decoding="async" />
        ) : (
          <div className="vv-product-card__photo vv-product-card__photo--empty" aria-hidden="true" />
        )}
      </div>
      <div className="vv-product-card__body">
        <h3 className="vv-product-card__name">{name}</h3>
        <p className="vv-product-card__price">{brl(price)}</p>
        <div className="vv-product-card__actions">
          <div className="vv-product-card__qty" role="group" aria-label={`Quantidade de ${name}`}>
            <button
              className="vv-product-card__step"
              type="button"
              aria-label="Diminuir"
              disabled={soldOut || qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
            >
              −
            </button>
            <span className="vv-product-card__count" aria-live="polite">
              {qty}
            </span>
            <button
              className="vv-product-card__step"
              type="button"
              aria-label="Aumentar"
              disabled={soldOut || qty >= 9}
              onClick={() => setQty((q) => Math.min(9, q + 1))}
            >
              +
            </button>
          </div>
          <button
            className={`vv-product-card__add${added ? " is-done" : ""}`}
            type="button"
            data-action="add"
            onClick={add}
            disabled={soldOut}
          >
            {soldOut ? (
              "Esgotado"
            ) : added ? (
              <>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Adicionado
              </>
            ) : (
              "Adicionar"
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
