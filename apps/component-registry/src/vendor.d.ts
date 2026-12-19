// react-server-dom-webpack não publica tipos; só usamos esta função.
declare module "react-server-dom-webpack/server" {
  import type { ReactNode } from "react";
  export function renderToPipeableStream(
    model: ReactNode,
    clientManifest: unknown,
    options?: { onError?: (error: unknown) => string | void },
  ): { pipe<T extends NodeJS.WritableStream>(destination: T): T; abort(reason?: unknown): void };
}
