import { MARK } from "./blocks.js";
import { esc } from "./html.js";
import { asset, CSP, fontFaces } from "./page.js";
import { computeStats, fraction } from "./stats.js";
import type { ReportData } from "./types.js";

/** What the 3D room needs from the run: the three numbers of the headline case. */
export interface SeanceData {
  counts: [string, string, string];
  labels: [string, string, string];
}

export function seanceData(data: ReportData): SeanceData {
  const h = computeStats(data).headline;
  return {
    counts: [fraction(h.scanRate), h.seedRate ? fraction(h.seedRate) : "?", h.chaos ? fraction(h.chaos) : "pending"],
    labels: ["scan runs that failed", "runs that fail under the possession seed", h.chaos ? "chaos seeds that fail after the exorcism" : "no exorcism recorded yet"],
  };
}

const STATES = ["Haunted", "Possessed", "Exorcised"] as const;
const LINES = ["Catch it.", "Trap it.", "Banish it."] as const;

/** The full-screen 3D séance room: one self-contained file, no network. */
export function buildSeance(data: ReportData): string {
  const s = computeStats(data);
  const d = seanceData(data);
  const name = s.headline.entry?.possession.target.fullName ?? s.headline.fallbackName;
  const h = s.headline;
  const lede = [`Every glyph is a test result. <strong>${esc(name)}</strong> failed ${h.scanRate.failures} of ${h.scanRate.runs} scan runs.`];
  if (h.seedRate) lede.push(`Its possession seed fails ${h.seedRate.failures} of ${h.seedRate.runs}.`);
  if (h.chaos) lede.push(`After the exorcism, ${h.chaos.failures} of ${h.chaos.runs} chaos seeds fail.`);
  const lines = LINES.map((l, i) => `<span class="l" data-line="${i}">${l}</span>`).join("");
  const buttons = STATES.map((label, i) =>
    `<button type="button" data-state="${i}" aria-pressed="${i === 0}"><kbd>${i + 1}</kbd>${label}</button>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="color-scheme" content="dark">
<meta name="description" content="A 3D séance: a flaky test's ghost made of ${esc(String(s.runs))}-run test results, haunted, possessed and exorcised.">
<title>POLTERGEIST · the séance (3D)</title>
<style>${fontFaces()}
${asset("base.css")}
${asset("seance.css")}</style>
</head>
<body class="seance">
<a class="skip" href="#controls">Skip to the controls</a>
<header class="nav"><div class="wrap">
  <a class="brand" href="index.html" aria-label="POLTERGEIST, back to the landing page"><span class="mark" aria-hidden="true">${MARK}</span><span>Poltergeist</span></a>
  <a class="btn btn-ghost" href="index.html">Back to the record</a>
</div></header>
<main id="main" class="room" data-state="0">
  <canvas id="seance" role="img" aria-label="Animated ghost made of test results, in 3D" data-seance="${esc(JSON.stringify(d))}"></canvas>
  <section class="copy" data-text aria-labelledby="seance-title">
    <p class="eyebrow"><span><em class="serif">Séance</em> · ${esc(data.scan.root)} · ${s.runs} runs</span></p>
    <h1 class="display" id="seance-title">${lines}</h1>
    <p class="lede">${lede.join(" ")}</p>
  </section>
  <div class="stage" id="stage" aria-hidden="true"></div>
  <aside class="readout" data-text aria-live="polite" aria-label="Current state">
    <p class="state"><span class="num" id="state-num">01</span><span id="state-name">${STATES[0]}</span></p>
    <b id="count">${esc(d.counts[0])}</b>
    <span id="count-label">${esc(d.labels[0])}</span>
  </aside>
  <nav class="controls" id="controls" data-text aria-label="Séance states">
    <div class="states">${buttons}</div>
    <p class="hint">Drag to orbit · keys 1 2 3</p>
  </nav>
</main>
<div class="grain" aria-hidden="true"></div>
<script>${asset("seance.js")}</script>
</body>
</html>
`;
}
