import { createRevalidateHandler } from "@poc/remote-next";

// Chamado pelo registry quando publica uma versão nova (corpo assinado com Ed25519).
export const POST = createRevalidateHandler();
