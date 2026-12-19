import { withRemoteComponents } from "@poc/remote-next/config";

// Zona de checkout: servida sob /checkout (a Home faz rewrite para cá).
export default withRemoteComponents({
  basePath: "/checkout",
  transpilePackages: ["@poc/vitrine-ui"],
});
