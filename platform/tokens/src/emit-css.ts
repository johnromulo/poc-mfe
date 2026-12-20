// Build: grava dist/tokens.css a partir dos tokens (a web importa @poc/tokens/tokens.css).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toCss } from "./index.js";

const out = fileURLToPath(new URL("./tokens.css", import.meta.url));
writeFileSync(out, toCss());
console.log(`[tokens] ${out}`);
