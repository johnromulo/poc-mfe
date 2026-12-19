// Fotos do catálogo moram no registry (CDN), não nos apps. O registry injeta a URL
// pública em todos os bundles remotos no momento da publicação (define do esbuild).
declare const __MFE_MEDIA_URL__: string | undefined;

const MEDIA_URL = typeof __MFE_MEDIA_URL__ === "string" ? __MFE_MEDIA_URL__ : "http://localhost:4001/media";

/** `image` nos props é uma chave do catálogo (ex.: "tenis-runner.jpg"), nunca uma URL livre. */
export function mediaUrl(key: string) {
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/.test(key)) return "";
  return `${MEDIA_URL}/${key}`;
}
