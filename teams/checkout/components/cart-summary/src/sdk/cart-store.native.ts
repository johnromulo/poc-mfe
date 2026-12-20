// Adaptadores do carrinho no APP MOBILE (React Native). Mesma porta (CartStore) e mesma regra
// (core) da web; o que muda é a plataforma:
//  - sem document.cookie: a sessão da API vai no cookie que o próprio fetch nativo guarda
//  - sem window.dispatchEvent: os componentes da tela se avisam por um canal em globalThis
// Os componentes importam "./sdk/cart-store.js" e o build nativo escolhe este arquivo (.native).
import type { CartItem } from "../contracts.js";
import { sanitizeCart } from "../core/cart.js";
import type { ApiCartStoreOptions, CartStore } from "./cart-store.js";

export type { ApiCartStoreOptions, CartStore } from "./cart-store.js";

export const CART_COOKIE = "mfe_cart";
export const SESSION_COOKIE = "mfe_session";
export const CART_CHANGED_EVENT = "mfe:cart:change";

type Listener = (items: CartItem[]) => void;

/** Canal da tela: um só para todos os bundles (cada componente embute este sdk, o canal é global). */
function channel(): Set<Listener> {
  const g = globalThis as { __MFE_CART_LISTENERS__?: Set<Listener> };
  return (g.__MFE_CART_LISTENERS__ ??= new Set());
}

function announce(items: CartItem[]) {
  channel().forEach((l) => l(items));
}

function subscribeChannel(listener: Listener) {
  channel().add(listener);
  return () => {
    channel().delete(listener);
  };
}

export function parseCartCookie(value: string | undefined): CartItem[] {
  if (!value) return [];
  try {
    return sanitizeCart(JSON.parse(decodeURIComponent(value)));
  } catch {
    return [];
  }
}

export function serializeCart(items: readonly CartItem[]): string {
  return encodeURIComponent(JSON.stringify(items));
}

/** No app não há cookie de carrinho: o "cookie store" vira memória da sessão do app. */
export function createCookieCartStore(): CartStore {
  return createMemoryCartStore();
}

/** Adaptador da API no app: GET/PUT /cart. O cookie de sessão é guardado pelo fetch nativo. */
export function createApiCartStore({ baseUrl, fetchImpl }: ApiCartStoreOptions): CartStore {
  const f = fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const call = async (method: "GET" | "PUT", items?: readonly CartItem[]): Promise<CartItem[]> => {
    const res = await f(`${baseUrl}/cart`, {
      method,
      credentials: "include",
      headers: items ? { "content-type": "application/json" } : undefined,
      body: items ? JSON.stringify({ items }) : undefined,
    });
    if (!res.ok) throw new Error(`[cart] API respondeu ${res.status}`);
    return sanitizeCart(((await res.json()) as { items?: unknown }).items);
  };
  return {
    read: () => call("GET"),
    async write(items) {
      const clean = await call("PUT", sanitizeCart(items));
      announce(clean);
      return clean;
    },
    subscribe: subscribeChannel,
  };
}

/** Só existe no SSR da web; no app não é usado. */
export async function fetchServerCart(): Promise<CartItem[] | null> {
  return null;
}

export function createMemoryCartStore(initial: readonly CartItem[] = []): CartStore {
  let items = sanitizeCart(initial);
  return {
    async read() {
      return items;
    },
    async write(next) {
      items = sanitizeCart(next);
      announce(items);
      return items;
    },
    subscribe: subscribeChannel,
  };
}
