// Contratos do "compre de novo". Só tipos.
import type { RemoteData } from "@poc/remote-api";

/** `limit` vai como param do contrato orders.history@1; `data` vem do motor. */
export type BuyAgainProps = { readonly limit?: number; readonly data?: RemoteData };
