import { esc } from "./html.js";
import { fraction } from "./stats.js";
import type { ReportStats } from "./stats.js";

export interface HeroStat {
  /** Trusted HTML: the number, with `<span class="bad|good">` accents. */
  valueHtml: string;
  label: string;
}

export interface Hero {
  eyebrow: string;
  badge?: string;
  /** Display lines, the last word of the last line is dimmed. */
  lines: string[];
  ledeHtml: string;
  stats: HeroStat[];
  /** The number shown for each phase of the séance: haunted, possessed, exorcised. */
  counts: [string, string, string];
  /** Optional glass pill shown under the lede. */
  link?: { label: string; href: string };
}

const PHASES = ["haunted", "possessed", "exorcised"] as const;

/** Breaks a test name into at most four display lines of similar length. */
export function displayLines(name: string): string[] {
  const words = name.trim().split(/\s+/);
  const count = Math.min(4, Math.max(1, Math.ceil(name.length / 11)));
  const limit = Math.ceil(name.length / count) + 2;
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= limit) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The three numbers the story turns on, from the headline case. */
export function headlineStats(s: ReportStats): HeroStat[] {
  const h = s.headline;
  const after = h.chaos ? fraction(h.chaos) : "pending";
  return [
    {
      valueHtml: h.seedRate ? `${fraction(h.scanRate)}<i> → </i><span class="bad">${fraction(h.seedRate)}</span>` : fraction(h.scanRate),
      label: "runs that fail: in the scan, then under the possession seed",
    },
    {
      valueHtml: `<span class="good">${after}</span>`,
      label: h.chaos ? "chaos seeds that fail after the exorcism" : "no exorcism recorded yet",
    },
    { valueHtml: `${s.possessed}/${s.haunted}`, label: "haunted tests possessed" },
    { valueHtml: `${s.weakened}`, label: `tests weakened, across ${s.exorcised} exorcism${s.exorcised === 1 ? "" : "s"}` },
  ];
}

export function renderHero(h: Hero): string {
  const longest = Math.max(...h.lines.map((l) => l.length));
  const lines = h.lines.map((line, i) => {
    const text = esc(line);
    if (i < h.lines.length - 1) return `<span class="l">${text}</span>`;
    const cut = text.lastIndexOf(" ");
    return `<span class="l">${cut < 0 ? `<span class="dim">${text}</span>` : `${text.slice(0, cut + 1)}<span class="dim">${text.slice(cut + 1)}</span>`}</span>`;
  }).join("");
  const stats = h.stats.map((s, i) => `<div class="stat rv" role="listitem" style="--i:${i + 3}"><b>${s.valueHtml}</b><span>${esc(s.label)}</span></div>`).join("");
  const rite = PHASES.map((p, i) => `<li${i === 0 ? ' class="on"' : ""}><span>${String(i + 1).padStart(2, "0")} ${p}</span><b>${esc(h.counts[i])}</b></li>`).join("");
  return `<section class="hero" id="top" data-phase="0" aria-labelledby="hero-title">
  <div class="bloom" aria-hidden="true"><i class="warm"></i><i class="haunt"></i><i class="core"></i></div>
  <canvas id="ghost" role="img" aria-label="Animated ghost made of test results"></canvas>
  <div class="wrap"><div class="hero-grid">
    <div class="hero-copy">
      <p class="eyebrow rv"><span>${esc(h.eyebrow)}</span>${h.badge ? `<span class="badge">${esc(h.badge)}</span>` : ""}</p>
      <h1 class="display rv" id="hero-title" style="--L:${longest};--i:1">${lines}</h1>
      <p class="lede rv" style="--i:2">${h.ledeHtml}</p>${h.link ? `
      <a class="pill-link rv" style="--i:3" href="${esc(h.link.href)}">${esc(h.link.label)}<span aria-hidden="true"> ↗</span></a>` : ""}
    </div>
    <div class="stage">
      <div class="stage-h"><p class="fig">Fig. 1 · the subject</p><button class="replay" type="button" data-ghost-replay>Replay séance ↺</button></div>
      <ol class="rite" id="rite" data-phase="0" aria-label="Séance phases">${rite}</ol>
    </div>
    <div class="stats" role="list">${stats}</div>
  </div></div>
</section>`;
}
