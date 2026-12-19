// Portas do carrinho e os adaptadores. A regra (core) não sabe onde o carrinho mora: a
// composição escolhe o adaptador. Cookie, API ou memória = mesma porta.
import type { CartItem } from "../contracts.js";
import { sanitizeCart } from "../core/cart.js";

export const CART_COOKIE = "mfe_cart";
/** Sessão do carrinho na API (cookie HttpOnly emitido pela API; o SSR do app repassa o valor). */
export const SESSION_COOKIE = "mfe_session";
/** Evento no window que sincroniza componentes da mesma página quando o carrinho muda. */
export const CART_CHANGED_EVENT = "mfe:cart:change";
const MAX_AGE_S = 7 * 24 * 3600;

/** Porta: onde o carrinho é lido, gravado e observado. Assíncrona: pode ser uma API. */
export interface CartStore {
  read(): Promise<CartItem[]>;
  write(items: readonly CartItem[]): Promise<CartItem[]>;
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

function readCookieCart(): CartItem[] {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${CART_COOKIE}=`));
  return parseCartCookie(raw?.slice(CART_COOKIE.length + 1));
}

function writeCookieCart(items: readonly CartItem[]) {
  document.cookie = `${CART_COOKIE}=${serializeCart(items)}; path=/; max-age=${MAX_AGE_S}; SameSite=Lax`;
}

function announce(items: CartItem[]) {
  window.dispatchEvent(new CustomEvent<CartItem[]>(CART_CHANGED_EVENT, { detail: items }));
}

function subscribeWindow(listener: (items: CartItem[]) => void) {
  const onChange = (e: Event) => listener((e as CustomEvent<CartItem[]>).detail);
  window.addEventListener(CART_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(CART_CHANGED_EVENT, onChange);
}

/** Adaptador do browser: cookie first-party (todas as zonas leem no SSR) + evento no window. */
export function createCookieCartStore(): CartStore {
  return {
    async read() {
      return readCookieCart();
    },
    async write(items) {
      const clean = sanitizeCart(items);
      writeCookieCart(clean);
      announce(clean);
      return clean;
    },
    subscribe: subscribeWindow,
  };
}

export type ApiCartStoreOptions = {
  /** base da API (ex.: http://localhost:4500) */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  /**
   * Espelha o carrinho no cookie `mfe_cart`: versões antigas dos componentes (fixadas em algum
   * app) ainda leem o cookie, e assim continuam vendo o mesmo carrinho.
   */
  mirrorCookie?: boolean;
};

/**
 * Adaptador da API (browser): GET/PUT /cart com o cookie de sessão. A regra roda no componente
 * (core); a API valida com a mesma regra e guarda o estado.
 */
export function createApiCartStore({ baseUrl, fetchImpl, mirrorCookie = true }: ApiCartStoreOptions): CartStore {
  const f = fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let migrated = false;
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
  const store: CartStore = {
    async read() {
      const items = await call("GET");
      // primeira vez nesta sessão: traz o que já estava no cookie (carrinho de antes da API)
      if (!items.length && mirrorCookie && !migrated) {
        migrated = true;
        const legacy = readCookieCart();
        if (legacy.length) return store.write(legacy);
      }
      migrated = true;
      return items;
    },
    async write(items) {
      const clean = await call("PUT", sanitizeCart(items));
      if (mirrorCookie) writeCookieCart(clean);
      announce(clean);
      return clean;
    },
    subscribe: subscribeWindow,
  };
  return store;
}

/**
 * Carrinho no SERVIDOR (SSR do app): repassa a sessão do usuário para a API. Devolve null se a
 * API não responder (o app pode cair no cookie).
 */
export async function fetchServerCart({
  baseUrl,
  session,
  fetchImpl,
}: {
  baseUrl: string;
  session: string;
  fetchImpl?: typeof fetch;
}): Promise<CartItem[] | null> {
  try {
    const res = await (fetchImpl ?? fetch)(`${baseUrl}/cart`, { headers: { "x-mfe-session": session }, cache: "no-store" });
    if (!res.ok) return null;
    return sanitizeCart(((await res.json()) as { items?: unknown }).items);
  } catch {
    return null;
  }
}

/** Adaptador em memória (testes, prévia). */
export function createMemoryCartStore(initial: readonly CartItem[] = []): CartStore {
  let items = sanitizeCart(initial);
  const listeners = new Set<(items: CartItem[]) => void>();
  return {
    async read() {
      return items;
    },
    async write(next) {
      items = sanitizeCart(next);
      listeners.forEach((l) => l(items));
      return items;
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
