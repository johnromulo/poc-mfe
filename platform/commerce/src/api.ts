// URL da API dos backends (na POC, a API mock). O registry injeta o valor em todos os bundles
// remotos no momento da publicação (define do esbuild), como a URL das fotos.
declare const __MFE_API_URL__: string | undefined;

const API_URL = typeof __MFE_API_URL__ === "string" ? __MFE_API_URL__ : "http://localhost:4500";

export function apiUrl(path = ""): string {
  return `${API_URL}${path}`;
}
