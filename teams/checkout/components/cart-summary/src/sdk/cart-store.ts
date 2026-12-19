// Portas do carrinho e o adaptador de cookie. A regra (core) não sabe onde o carrinho mora:
// a composição escolhe o adaptador. Trocar cookie por API = outro adaptador, mesma porta.
import type { CartItem } from "../contracts.js";
import { sanitizeCart } from "../core/cart.js";

export const CART_COOKIE = "mfe_cart";
/** Evento no window que sincroniza componentes da mesma página quando o carrinho muda. */
export const CART_CHANGED_EVENT = "mfe:cart:change";
const MAX_AGE_S = 7 * 24 * 3600;

/** Porta: onde o carrinho é lido, gravado e observado. */
export interface CartStore {
  read(): CartItem[];
  write(items: readonly CartItem[]): void;
  /** avisa a cada mudança (inclusive vinda de outro componente); devolve o cancelamento */
  subscribe(listener: (items: CartItem[]) => void): () => void;
}

/** Lê o valor do cookie (no servidor, `cookies().get(CART_COOKIE)?.value`). Nunca lança. */
export function parseCartCookie(value: string | undefined): CartItem[] {
  if (!value) return [];
  for (const text of [value, safeDecode(value)]) {
    try {
      return sanitizeCart(JSON.parse(text));
    } catch {
      // tenta o próximo formato
    }
  }
  return [];
}

export function serializeCart(items: readonly CartItem[]): string {
  return encodeURIComponent(JSON.stringify(items));
}

/** Adaptador do browser: cookie first-party (todas as zonas leem no SSR) + evento no window. */
export function createCookieCartStore(): CartStore {
  return {
    read() {
      const raw = document.cookie.split("; ").find((c) => c.startsWith(`${CART_COOKIE}=`));
      return parseCartCookie(raw?.slice(CART_COOKIE.length + 1));
    },
    write(items) {
      const clean = sanitizeCart(items);
      document.cookie = `${CART_COOKIE}=${serializeCart(clean)}; path=/; max-age=${MAX_AGE_S}; SameSite=Lax`;
      window.dispatchEvent(new CustomEvent<CartItem[]>(CART_CHANGED_EVENT, { detail: clean }));
    },
    subscribe(listener) {
      const onChange = (e: Event) => listener((e as CustomEvent<CartItem[]>).detail);
      window.addEventListener(CART_CHANGED_EVENT, onChange);
      return () => window.removeEventListener(CART_CHANGED_EVENT, onChange);
    },
  };
}

/** Adaptador em memória (testes, prévia). */
export function createMemoryCartStore(initial: readonly CartItem[] = []): CartStore {
  let items = sanitizeCart(initial);
  const listeners = new Set<(items: CartItem[]) => void>();
  return {
    read: () => items,
    write(next) {
      items = sanitizeCart(next);
      listeners.forEach((l) => l(items));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
