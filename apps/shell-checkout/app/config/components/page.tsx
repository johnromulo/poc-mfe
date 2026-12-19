import { createVersionsPage } from "@poc/remote-next/versions";
import { CartPlaceholder, SiteFooter, SiteHeader } from "@poc/ui/site";

export { versionsMetadata as metadata } from "@poc/remote-next/versions";

// A tela vem do motor; o app só dá a rota e o "chrome" (cabeçalho e rodapé).
const Versions = createVersionsPage({ host: "shell-checkout" });

export default function ComponentVersionsPage() {
  return (
    <>
      <SiteHeader zone="admin" host="shell-checkout" cart={<CartPlaceholder />} />
      <Versions />
      <SiteFooter />
    </>
  );
}
