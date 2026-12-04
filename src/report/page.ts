import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FONTS } from "./fonts.js";
import { DEFS } from "./blocks.js";
import { esc } from "./html.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const asset = (name: string) => readFileSync(path.join(HERE, "assets", name), "utf8");

let cache: { css: string; js: string } | undefined;

/** The @font-face rules, with the fonts inlined as base64. */
export function fontFaces(): string {
  return FONTS.map((f) => {
    const data = readFileSync(path.join(HERE, "fonts", f.file)).toString("base64");
    return `@font-face{font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight};font-display:block;src:url(data:font/woff2;base64,${data}) format("woff2")}`;
  }).join("\n");
}

/** CSS with the fonts inlined, and the page scripts. Read once per process. */
function assets(): { css: string; js: string } {
  cache ??= { css: `${fontFaces()}\n${asset("base.css")}\n${asset("sections.css")}`, js: `${asset("page.js")}\n${asset("ghost.js")}` };
  return cache;
}

/** A browser may not fetch anything: everything the page needs is in the file. */
export const CSP = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:";

export interface Shell {
  title: string;
  description: string;
  /** Inner HTML of <main>. */
  main: string;
  /** HTML before <main>: the nav. */
  header: string;
  /** HTML after <main>. */
  footer: string;
}

export function renderShell(s: Shell): string {
  const { css, js } = assets();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="color-scheme" content="dark">
<meta name="description" content="${esc(s.description)}">
<title>${esc(s.title)}</title>
<script>(function(d){var r=d.documentElement;r.classList.add("js");var go=function(){r.classList.add("ready")};setTimeout(go,1200);if(d.fonts)Promise.all(["500 1em Geist Mono","400 1em Geist","italic 1em Instrument Serif"].map(function(f){return d.fonts.load(f)})).then(go,go);else go()})(document)</script>
<style>${css}</style>
</head>
<body>
<a class="skip" href="#main">Skip to the record</a>
${DEFS}
${s.header}
<main id="main">
${s.main}
</main>
${s.footer}
<div class="tip" id="tip" role="tooltip"></div>
<div class="grain" aria-hidden="true"></div>
<script>${js}</script>
</body>
</html>
`;
}
