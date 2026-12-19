import { withRemoteComponents } from "@poc/remote-next/config";

const CHECKOUT_URL = process.env.CHECKOUT_ZONE_URL ?? "http://localhost:3001";

// Multi-zones: a Home é a zona "raiz" e delega /checkout para outro micro front-end.
// Esta zona usa Cache Components (Next 16): PPR + `use cache` nos componentes remotos.
// O checkout NÃO liga — cada micro front-end escolhe seu modelo de renderização.
export default withRemoteComponents({
  cacheComponents: true,
  transpilePackages: ["@poc/vitrine-ui"],
  partialPrefetching: true,
  async rewrites() {
    return [
      { source: "/checkout", destination: `${CHECKOUT_URL}/checkout` },
      { source: "/checkout/:path*", destination: `${CHECKOUT_URL}/checkout/:path*` },
    ];
  },
});
