// Build do bundle do app mobile (React Native/Expo), usado pela publicação e pelo backfill nativo.
import * as esbuild from "esbuild";
import { existsSync } from "node:fs";
import path from "node:path";

// Shared scope do app MOBILE (Expo): o app fornece estes módulos (singleton) e o bundle nativo
// não os carrega. O design system nativo (@poc/ui-native) e os tokens também são do app: um tema
// só para todos os componentes, como o tokens.css na web.
export const NATIVE_SHARED = ["react", "react/jsx-runtime", "react-native", "@poc/ui-native", "@poc/tokens", "@poc/remote-api"];
const NATIVE_SHARED_RE = new RegExp(`^(${NATIVE_SHARED.map((k) => k.replace(/[/-]/g, "\\$&")).join("|")})(/.*)?$`);
// o que é só da web e não pode entrar no bundle nativo (DOM, shadcn, ícones svg do browser)
const WEB_ONLY_RE = /node_modules[\\/](react-dom|lucide-react|@radix-ui|tailwind-merge|class-variance-authority)[\\/]|platform[\\/]ui[\\/]/;

// Resolução por plataforma (como o Metro): `./x.js` vira `./x.native.js` quando o arquivo existe.
// Vale para o componente e para as camadas de outros times que ele embute (ex.: o sdk do carrinho).
const nativePlatformPlugin: esbuild.Plugin = {
  name: "native-platform",
  setup(b) {
    b.onResolve({ filter: NATIVE_SHARED_RE }, (a) => ({ path: a.path, external: true }));
    b.onResolve({ filter: /^\.\.?\// }, (a) => {
      if (/\.native\.[jt]sx?$/.test(a.path)) return undefined;
      const base = path.resolve(a.resolveDir, a.path).replace(/\.(m?js|jsx|tsx?)$/, "");
      for (const ext of [".native.js", ".native.tsx", ".native.ts"]) {
        if (existsSync(base + ext)) return { path: base + ext };
      }
      return undefined;
    });
  },
};

/** Bundle do app mobile: CommonJS que o motor nativo executa com o shared scope do app. */
export async function bundleNative(
  name: string,
  entry: string,
  opts: { define: Record<string, string>; absWorkingDir: string; sourcesOf: (m: esbuild.Metafile) => string[]; nodePaths?: string[] },
) {
  const r = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    jsx: "automatic",
    format: "cjs",
    platform: "neutral",
    mainFields: ["react-native", "module", "main"],
    conditions: ["react-native"],
    // Hermes (motor JS do React Native)
    target: "es2019",
    minify: true,
    legalComments: "none",
    define: opts.define,
    plugins: [nativePlatformPlugin],
    metafile: true,
    absWorkingDir: opts.absWorkingDir,
    ...(opts.nodePaths ? { nodePaths: opts.nodePaths } : {}),
  });
  const webOnly = Object.keys(r.metafile.inputs).find((f) => WEB_ONLY_RE.test(f));
  if (webOnly) {
    throw new Error(`${name}: o bundle nativo puxou código só da web (${webOnly}). Crie a view .native.tsx com @poc/ui-native.`);
  }
  return { code: Buffer.from(r.outputFiles[0]!.contents), inputs: opts.sourcesOf(r.metafile) };
}
