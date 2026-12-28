import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** Fonts are embedded in the page, so every device and the PDF use the same letters. */
function face(script: "devanagari" | "gujarati", subset: string, range: string): string {
  const file = require.resolve(
    `@fontsource-variable/noto-sans-${script}/files/noto-sans-${script}-${subset}-wght-normal.woff2`,
  );
  const data = readFileSync(file).toString("base64");
  return `@font-face{font-family:"Receipt";font-weight:100 900;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
}

let base: string | undefined;
let gujarati: string | undefined;

export function fontCss(text: string): string {
  base ??= [
    face("devanagari", "latin", "U+20-7E,U+A0-FF,U+2013-2014,U+2018-201D,U+2022,U+2026"),
    face("devanagari", "devanagari", "U+900-97F,U+1CD0-1CF9,U+200C-200D,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF"),
  ].join("");
  if (!/[\u0A80-\u0AFF]/.test(text)) return base;
  gujarati ??= face("gujarati", "gujarati", "U+A81-AFF");
  return base + gujarati;
}
