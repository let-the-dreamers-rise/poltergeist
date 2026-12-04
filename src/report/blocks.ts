import type { Cell, ScanTest } from "../scan/scan.js";
import type { ChaosVector } from "../chaos/index.js";
import { esc } from "./html.js";
import { cellTip } from "./vector-text.js";

export interface NavLink {
  id: string;
  label: string;
}

export const CHAPTERS: NavLink[] = [
  { id: "detect", label: "Detect" },
  { id: "possess", label: "Possess" },
  { id: "autopsy", label: "Autopsy" },
  { id: "exorcise", label: "Exorcise" },
  { id: "proof", label: "Proof" },
];

export const MARK = "·●·\n▒▒▒\n░·░";

export function nav(cta: { label: string; href: string }): string {
  const pills = CHAPTERS.map((c) => `<a href="#${c.id}">${c.label}</a>`).join("");
  return `<header class="nav"><div class="wrap">
  <a class="brand" href="#top" aria-label="POLTERGEIST, back to the top"><span class="mark" aria-hidden="true">${MARK}</span><span>Poltergeist</span></a>
  <nav class="pills" aria-label="Chapters">${pills}</nav>
  <a class="btn btn-solid" href="${esc(cta.href)}">${esc(cta.label)}</a>
</div></header>`;
}

/** Chapter heading: a numbered serif eyebrow, a display title (may contain one `<em class="serif">`), and a short lead. */
export function chapterHead(num: number, label: string, titleHtml: string, sub: string, headingId: string): string {
  return `<div class="chapter-head rv">
  <p class="eyebrow"><span class="num">${String(num).padStart(2, "0")}</span><span>${esc(label)}</span></p>
  <h2 class="h2" id="${headingId}">${titleHtml}</h2>
  ${sub ? `<p class="sub">${sub}</p>` : ""}
</div>`;
}

export interface StripOptions {
  /** Row index, delays the flicker-in so rows cascade. */
  row?: number;
  vectors?: ChaosVector[];
  label: string;
  /** Large cells with a shuffled colour order: the séance strip. */
  seance?: boolean;
}

/** Deterministic permutation of 0..n-1, used so the red wash does not sweep left to right. */
export function scatter(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = 2463534242;
  for (let i = n - 1; i > 0; i--) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const j = (s >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** One cell per run. The strip itself is focusable: arrow keys move through the cells and show their tooltip. */
export function strip(cells: Cell[], opts: StripOptions): string {
  const order = scatter(cells.length);
  const spans = cells.map((state, i) => {
    const waves = opts.seance ? ` --w:${i}` : "";
    const tip = esc(cellTip(i, opts.vectors?.[i]));
    return `<span class="c" data-s="${state}" data-tip="${tip}" style="--k:${order[i]}${waves}"></span>`;
  }).join("");
  const failed = cells.flatMap((c, i) => (c === "fail" ? [i + 1] : []));
  const summary = failed.length ? `failed in run${failed.length === 1 ? "" : "s"} ${failed.join(", ")} of ${cells.length}` : `passed all ${cells.length} runs`;
  return `<div class="strip${opts.seance ? "" : " flick"}" style="--n:${cells.length};--row:${opts.row ?? 0}" role="group" tabindex="0" aria-label="${esc(`${opts.label}: ${summary}. Use the arrow keys to inspect each run.`)}">${spans}</div>`;
}

export const rateText = (t: ScanTest): string => `${(t.failureRate * 100).toFixed(1)}%`;

/** A wax seal for one canon check. Wax colours come from the gradients in `defs`. */
export function sealSvg(id: string, pass: boolean, rule: string, i: number): string {
  const points = Array.from({ length: 120 }, (_, k) => {
    const a = (k / 120) * Math.PI * 2;
    const r = 40 + 2.6 * Math.sin(a * 13) + 1.4 * Math.sin(a * 5 + 1.3);
    return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
  });
  const wax = pass ? "url(#wax-pass)" : "url(#wax-fail)";
  return `<figure class="seal" style="--i:${i}" role="img" aria-label="${esc(`${id} ${pass ? "holds" : "broken"}: ${rule}`)}">
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M${points.join("L")}Z" fill="${wax}"/>
    <circle cx="50" cy="50" r="29" fill="none" stroke="rgba(26,18,5,.45)" stroke-width="1.6"/>
    <circle cx="50" cy="50" r="31" fill="none" stroke="rgba(255,255,255,.22)" stroke-width=".7"/>
    <text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-family="Geist Mono, monospace" font-weight="600" font-size="17" fill="rgba(26,18,5,.82)">${id}</text>
  </svg>
  <figcaption>${pass ? "holds" : "broken"}</figcaption>
</figure>`;
}

/** Shared SVG paint servers, referenced by every seal. */
export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <radialGradient id="wax-pass" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffd58a"/><stop offset=".55" stop-color="#ffb547"/><stop offset="1" stop-color="#c9741c"/></radialGradient>
  <radialGradient id="wax-fail" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ff8c98"/><stop offset=".55" stop-color="#ff4d5e"/><stop offset="1" stop-color="#a21c2c"/></radialGradient>
</defs></svg>`;
