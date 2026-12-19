// Contrato do carrinho compartilhado entre zonas (micro front-ends).
// Estado vive num cookie first-party → qualquer zona lê no SSR; eventos no window
// sincronizam componentes da mesma página.
export type CartItem = { id: string; name: string; price: number; qty: number; image?: string };

export const CART_COOKIE = "mfe_cart";
export const EVT_ADD = "mfe:cart:add";
export const EVT_CHANGE = "mfe:cart:change";

export function readCart(): CartItem[] {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(CART_COOKIE + "="));
  if (!raw) return [];
  try {
    const items = JSON.parse(decodeURIComponent(raw.slice(CART_COOKIE.length + 1)));
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]) {
  document.cookie = `${CART_COOKIE}=${encodeURIComponent(JSON.stringify(items))}; path=/; max-age=604800; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent(EVT_CHANGE, { detail: items }));
}

export function addToCart(item: CartItem) {
  const items = readCart();
  const found = items.find((i) => i.id === item.id);
  if (found) found.qty += item.qty;
  else items.push(item);
  writeCart(items);
}

export const countItems = (items: CartItem[]) => items.reduce((n, i) => n + i.qty, 0);
export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
