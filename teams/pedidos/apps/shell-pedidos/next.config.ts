import { withRemoteComponents } from "@poc/remote-next/config";

// Zona "Meus pedidos" (time pedidos): servida sob /pedidos (a Home faz rewrite para cá).
export default withRemoteComponents({
  basePath: "/pedidos",
  transpilePackages: ["@poc/ui"],
});
