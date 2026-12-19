import { withRemoteComponents } from "@poc/remote-next/config";

const CHECKOUT_URL = process.env.CHECKOUT_ZONE_URL ?? "http://localhost:3001";
const PEDIDOS_URL = process.env.PEDIDOS_ZONE_URL ?? "http://localhost:3002";

// Multi-zones: a Home é a zona "raiz" e delega /checkout para outro micro front-end.
// Esta zona usa Cache Components (Next 16): PPR + `use cache` nos componentes remotos.
// O checkout NÃO liga — cada micro front-end escolhe seu modelo de renderização.
export default withRemoteComponents({
  cacheComponents: true,
  transpilePackages: ["@poc/ui"],
  partialPrefetching: true,
  async rewrites() {
    return [
      { source: "/checkout", destination: `${CHECKOUT_URL}/checkout` },
      { source: "/checkout/:path*", destination: `${CHECKOUT_URL}/checkout/:path*` },
      // zona do time de pedidos
      { source: "/pedidos", destination: `${PEDIDOS_URL}/pedidos` },
      { source: "/pedidos/:path*", destination: `${PEDIDOS_URL}/pedidos/:path*` },
    ];
  },
});
