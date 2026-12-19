// Plugin de config do Next: cada micro front-end só faz `withRemoteComponents(config)`.
import type { NextConfig } from "next";

// O motor roda como pacote externo (Node nativo, fora do bundle do Next). A integração passa
// pelo compilador do Next por causa das diretivas "use cache" / "use server".
const PKGS_EXTERNAL = ["@poc/remote-runtime"];
const PKGS_TRANSPILE = ["@poc/remote-next"];

export function withRemoteComponents(config: NextConfig = {}): NextConfig {
  const registry = process.env.REMOTE_REGISTRY_URL ?? "http://localhost:4001";
  const isDev = process.env.NODE_ENV !== "production";

  // CSP: código remoto só entra via blob: (após SRI) e só pode ser buscado do registry.
  // CSS e fotos dos componentes também vêm do registry (CSS com SRI no <link>).
  // Em dev o Next precisa de 'unsafe-eval' (HMR/React refresh).
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' blob:${isDev ? " 'unsafe-eval'" : ""}`,
    `connect-src 'self' ${registry}${isDev ? " ws:" : ""}`,
    `style-src 'self' 'unsafe-inline' ${registry}`,
    `img-src 'self' data: ${registry}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const userHeaders = config.headers;
  return {
    ...config,
    // o motor precisa saber o modelo de renderização do app para oferecer os modos de carregamento
    // possíveis (cache sob demanda só com Cache Components; bloqueante só sem)
    env: { ...config.env, REMOTE_RENDERING: config.cacheComponents ? "ppr" : "dynamic" },
    serverExternalPackages: [...(config.serverExternalPackages ?? []), ...PKGS_EXTERNAL],
    transpilePackages: [...(config.transpilePackages ?? []), ...PKGS_TRANSPILE],
    async headers() {
      const own = userHeaders ? await userHeaders() : [];
      return [...own, { source: "/:path*", headers: [{ key: "Content-Security-Policy", value: csp }] }];
    },
  };
}
