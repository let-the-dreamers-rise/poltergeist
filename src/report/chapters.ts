import { readFileSync } from "node:fs";
import path from "node:path";
import { RULES } from "../exorcist/render.js";
import { parseAutopsy, type AutopsyStep } from "./autopsy-view.js";
import { chapterHead, rateText, sealSvg, strip } from "./blocks.js";
import { splitDiff, type DiffFile, type DiffRow, type Side } from "./diffview.js";
import { esc } from "./html.js";
import { highlightLine } from "./highlight.js";
import { CLI } from "./session.js";
import { seedId, sigilSvg } from "./sigil.js";
import { chaosRate, fraction, isExorcised, pct, scanTestFor, type ReportStats } from "./stats.js";
import type { PossessionEntry, ReportData } from "./types.js";
import { vectorPairs } from "./vector-text.js";

const pending = (html: string) => `<div class="panel pending rv"><p class="sub">${html}</p></div>`;

/* 01 Detect */

export function renderDetect(data: ReportData, stats: ReportStats): string {
  const h = stats.headline;
  const featured = h.entry ? scanTestFor(data, h.entry) : data.scan.tests.find((t) => t.verdict !== "STABLE");
  const seance = featured ? `<div class="panel seance rv" data-phase="0" aria-label="The séance for ${esc(featured.name)}">
    <div class="seance-head">
      <div class="seance-steps" aria-hidden="true">
        <span class="st0">haunted<b>${fraction(h.scanRate)}</b></span>
        <span class="st1">possessed<b>${h.seedRate ? fraction(h.seedRate) : "—"}</b></span>
        <span class="st2">exorcised<b>${h.chaos ? fraction(h.chaos) : "—"}</b></span>
      </div>
      <button class="btn btn-ghost" type="button" data-replay>Replay ↺</button>
    </div>
    ${strip(featured.cells, { vectors: data.scan.vectors, label: `${featured.name}, the séance`, seance: true })}
    <p class="sr">Phase 1 shows the scan: scattered failures. Phase 2 shows the possession seed failing every run. Phase 3 shows the same runs passing after the exorcism.</p>
  </div>` : "";
  const rows = data.scan.tests.map((t, i) => `<div class="scan-row rv" style="--i:${Math.min(i, 8)}">
    <div><span class="t-name">${esc(t.name)}</span><span class="t-file">${esc(t.file)}</span></div>
    ${strip(t.cells, { row: i, vectors: data.scan.vectors, label: t.name })}
    <div class="rate">${rateText(t)}<span class="verdict v-${t.verdict}">${t.verdict}</span></div>
  </div>`).join("");
  return `<section class="chapter" id="detect" aria-labelledby="h-detect"><div class="wrap">
  ${chapterHead(1, "Detect", `Every test, run ${data.scan.runs} times under <em class="serif">chaos</em>.`,
    `${stats.haunted} of ${data.scan.tests.length} tests in <code>${esc(data.scan.root)}</code> failed at least once, each run under its own chaos vector. Hover or focus a cell to see the vector that run used.`, "h-detect")}
  ${seance}
  <div class="scan" role="list" aria-label="Scan results">${rows}</div>
  <p class="legend rv"><span><i style="background:var(--haunt)"></i>failed</span><span><i style="background:var(--pass)"></i>passed</span><span><i style="box-shadow:inset 0 0 0 1px var(--hair)"></i>skipped</span></p>
</div></section>`;
}

/* 02 Possess */

function seedCard(e: PossessionEntry, index: number): string {
  const p = e.possession;
  const pairs = vectorPairs(p.vector);
  pairs.push(["reproduces", `${fraction(p.reproduction)} runs fail`], ["found in", `${p.search.probes} probes, ${p.search.shrinkSteps} shrink steps`]);
  const kv = pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  return `<article class="panel seed rv" id="case-${esc(e.slug)}" style="--i:${index % 3}">
  <div class="seed-top">
    <div><p class="seed-id">${seedId(p.vector)} · CASE ${String(index + 1).padStart(2, "0")}</p><h3>${esc(p.target.fullName)}</h3></div>
    ${sigilSvg(p.vector)}
  </div>
  <dl class="kv">${kv}</dl>
  <div class="seed-foot">
    <small>${esc(p.target.file)}</small>
    <button class="btn btn-ghost copy" type="button" data-copy="${esc(JSON.stringify(p.vector))}" aria-label="Copy the possession seed of ${esc(p.target.fullName)}"><span class="cp">Copy seed</span><span class="ck">✓ Copied</span></button>
  </div>
</article>`;
}

export function renderPossess(data: ReportData): string {
  const cards = data.entries.map(seedCard).join("");
  return `<section class="chapter" id="possess" aria-labelledby="h-possess"><div class="wrap">
  ${chapterHead(2, "Possess", `The ghost, caught in one <em class="serif">seed</em>.`,
    "A fast-check search over the chaos vector finds a failing run, then shrinks it to the perturbations that matter. What is left fails every time: the possession seed.", "h-possess")}
  ${cards ? `<div class="cards three">${cards}</div>` : pending("Nothing possessed yet. Run <code>poltergeist possess --from-scan</code>.")}
</div></section>`;
}

/* 03 Autopsy */

const LANG = /\.[cm]?[jt]sx?$/;

function sourceLines(root: string, file: string, line: number): Side[] | undefined {
  try {
    const lines = readFileSync(path.resolve(root, file), "utf8").split(/\r?\n/);
    const from = Math.max(1, line - 3);
    return lines.slice(from - 1, line + 2).map((text, i) => ({ no: from + i, text }));
  } catch {
    return undefined;
  }
}

function codeBlock(root: string, step: AutopsyStep, kind: "hit" | "reach"): string {
  const [file = "", lineText = "0"] = step.location!.split(/:(?=\d+$)/);
  const line = Number(lineText);
  const lines = sourceLines(root, file, line) ?? [{ no: line, text: step.code ?? "" }];
  const body = lines.map((l) => `<div class="ln${l.no === line ? ` ${kind}` : ""}"><i>${l.no}</i><span>${LANG.test(file) ? highlightLine(l.text) : esc(l.text)}</span></div>`).join("");
  return `<div class="code"><div class="code-h"><span>${esc(file)}</span><span>line ${line}</span></div><div class="code-b">${body}</div></div>`;
}

function stepHtml(root: string, step: AutopsyStep, last: boolean): string {
  const isPerturbation = /^Perturbations/i.test(step.title);
  const notes = isPerturbation
    ? `<ul class="chips">${step.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`
    : step.notes.map((n) => `<p class="said">${esc(n)}</p>`).join("");
  const code = step.location ? codeBlock(root, step, /^Code reached/i.test(step.title) ? "reach" : "hit") : "";
  return `<li${last ? ` class="fail"` : ""}><h4>${esc(step.title)}</h4>${code}${notes}</li>`;
}

export function renderAutopsy(data: ReportData): string {
  const items = data.entries.map((e, i) => {
    const steps = parseAutopsy(e.autopsy);
    const list = steps.length
      ? `<ol class="tl">${steps.map((s, k) => stepHtml(e.possession.target.root, s, k === steps.length - 1)).join("")}</ol>`
      : `<p class="sub">No autopsy was written for this possession.</p>`;
    return `<article class="panel autopsy rv" style="--i:${i % 2}"><h3>${esc(e.possession.target.fullName)}</h3>${list}</article>`;
  }).join("");
  return `<section class="chapter" id="autopsy" aria-labelledby="h-autopsy"><div class="wrap">
  ${chapterHead(3, "Autopsy", `Anatomy of the <em class="serif">race</em>.`,
    "Which perturbation was active, which line it reached, and which assertion broke. Read top to bottom.", "h-autopsy")}
  ${items ? `<div class="cards">${items}</div>` : pending("No autopsies yet. They are written next to each <code>possession.json</code>.")}
</div></section>`;
}

/* 04 Exorcise */

function diffCell(side: Side | undefined, kind: "del" | "add" | "ctx", dup = false, ts = true): string {
  if (!side) return `<div class="dc empty"></div>`;
  const cls = kind === "ctx" ? "dc" : `dc ${kind}`;
  return `<div class="${cls}${dup ? " dup" : ""}"><i>${side.no}</i><span>${ts ? highlightLine(side.text) : esc(side.text)}</span></div>`;
}

function diffRow(row: DiffRow, ts: boolean): string {
  if (row.kind === "hunk") return `<div class="hunk">${esc(row.header)}</div>`;
  if (row.kind === "ctx") return `<div class="dr">${diffCell(row.left, "ctx", false, ts)}${diffCell(row.right, "ctx", true, ts)}</div>`;
  return `<div class="dr">${diffCell(row.left, "del", false, ts)}${diffCell(row.right, "add", false, ts)}</div>`;
}

function diffHtml(file: DiffFile): string {
  const ts = LANG.test(file.path);
  return `<figure class="diff"><figcaption class="diff-h"><b>${esc(file.path)}${file.status === "added" ? " (new)" : ""}</b><span><span class="add">+${file.added}</span> <span class="del">−${file.removed}</span></span></figcaption>
<div class="diff-b">${file.rows.map((r) => diffRow(r, ts)).join("")}</div></figure>`;
}

function exorcismCase(e: PossessionEntry, index: number): string {
  const name = esc(e.possession.target.fullName);
  if (!e.exorcism) {
    return `<article class="case rv"><div class="case-h"><h3>${name}</h3></div>
  <div class="panel pending"><p class="sub">Awaiting exorcism.</p><code>${CLI} exorcise ${esc(e.slug)}</code></div></article>`;
  }
  const { record, patch } = e.exorcism;
  const seals = record.checks.map((c, i) => sealSvg(c.id, c.pass, RULES[c.id], i)).join("");
  const rows = record.checks.map((c) => `<tr><td class="id">${c.id}</td><td>${esc(RULES[c.id])}</td><td class="ev">${esc(c.evidence)}</td><td class="res ${c.pass ? "pill-pass" : "pill-fail"}">${c.pass ? "✓ pass" : "✗ FAIL"}</td></tr>`).join("");
  return `<article class="case" id="exorcism-${esc(e.slug)}">
  <div class="case-h rv"><h3>${name}</h3><p class="sub">${record.revisions} revision${record.revisions === 1 ? "" : "s"} · ${(record.durationMs / 1000).toFixed(0)} s · branch <code>${esc(record.branch)}</code></p></div>
  <div class="seals" role="group" aria-label="Seals E-1 to E-6 for ${name}">${seals}</div>
  <table class="canon rv"><thead><tr><th>Seal</th><th>Rule</th><th>Evidence</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="rv">${splitDiff(patch).map(diffHtml).join("")}</div>
</article>`;
}

export function renderExorcise(data: ReportData): string {
  const cases = data.entries.map(exorcismCase).join("");
  const note = data.demo ? " The exorcisms in this demo were recorded from real <code>poltergeist exorcise</code> runs with the headless Kiro agent, and replay here without a Kiro call." : "";
  return `<section class="chapter" id="exorcise" aria-labelledby="h-exorcise"><div class="wrap">
  ${chapterHead(4, "Exorcise", `Six seals, or <em class="serif">no</em> fix.`,
    `The exorcist agent proposes a fix. Deterministic code accepts or rejects it against the canon, E-1 to E-6.${note}`, "h-exorcise")}
  ${cases || pending("No possessions to exorcise yet.")}
</div></section>`;
}

/* 05 Proof */

function proofRow(data: ReportData, e: PossessionEntry): string {
  const scanned = scanTestFor(data, e);
  const chaos = chaosRate(e);
  const before = { failures: scanned?.failures ?? 0, runs: data.scan.runs };
  const after = chaos ?? e.exorcism!.record.after;
  const filled = after.runs ? Math.round(((after.runs - after.failures) / after.runs) * 50) : 0;
  const bar = Array.from({ length: 50 }, (_, k) => `<i style="--k:${k}"${k >= filled ? ` class="x"` : ""}></i>`).join("");
  return `<div class="proof">
  <div><p class="proof-name rv">${esc(e.possession.target.fullName)}</p>
  <p class="big rv" aria-label="${pct(before)} before, ${pct(after)} after"><span class="bad">${pct(before)}</span><span class="arrow">→</span><span class="good">${pct(after)}</span></p></div>
  <div class="bar-wrap"><div class="bar" role="img" aria-label="${after.runs - after.failures} of ${after.runs} runs passed after the fix">${bar}</div>
  <p class="bar-note"><span><b>${after.runs - after.failures}/${after.runs}</b> runs pass after the fix</span><span>seed: ${fraction(e.exorcism!.record.before)} fail → ${fraction(e.exorcism!.record.after)}</span></p></div>
</div>`;
}

export function renderProof(data: ReportData): string {
  const done = data.entries.filter(isExorcised);
  const rows = done.map((e) => proofRow(data, e)).join("");
  return `<section class="chapter" id="proof" aria-labelledby="h-proof"><div class="wrap">
  ${chapterHead(5, "Proof", `The ghost is <em class="serif">gone</em>.`,
    "Failure rate in the scan before the fix, and under 500 fresh chaos seeds after it.", "h-proof")}
  ${rows ? `<div class="proofs">${rows}</div>` : pending("No exorcisms recorded yet, so there is nothing to prove.")}
</div></section>`;
}
