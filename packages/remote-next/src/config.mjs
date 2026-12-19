// Plugin de config do Next: cada micro front-end só faz `withRemoteComponents(config)`.
const PKGS_EXTERNAL = ["@poc/remote-runtime"];
const PKGS_TRANSPILE = ["@poc/remote-next"];

/** @param {import('next').NextConfig} config */
export function withRemoteComponents(config = {}) {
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
    serverExternalPackages: [...(config.serverExternalPackages ?? []), ...PKGS_EXTERNAL],
    transpilePackages: [...(config.transpilePackages ?? []), ...PKGS_TRANSPILE],
    async headers() {
      const own = userHeaders ? await userHeaders() : [];
      return [...own, { source: "/:path*", headers: [{ key: "Content-Security-Policy", value: csp }] }];
    },
  };
}
