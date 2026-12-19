import "server-only";
import { cookies } from "next/headers";

// Leitura server-side do contrato de carrinho (cookie escrito pelos componentes remotos).
// O cookie é input do usuário: validamos o formato antes de repassar como props.
export type CartItem = { id: string; name: string; price: number; qty: number };

export async function getCart(): Promise<CartItem[]> {
  const raw = (await cookies()).get("mfe_cart")?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (i) =>
          i && typeof i.id === "string" && typeof i.name === "string" &&
          Number.isFinite(i.price) && Number.isInteger(i.qty) && i.qty > 0 && i.qty < 1000,
      )
      .slice(0, 50)
      .map(({ id, name, price, qty }) => ({ id: id.slice(0, 64), name: name.slice(0, 120), price, qty }));
  } catch {
    return [];
  }
}

export const countItems = (items: CartItem[]) => items.reduce((n, i) => n + i.qty, 0);
