import { nav } from "./blocks.js";
import { renderAutopsy, renderDetect, renderExorcise, renderPossess, renderProof } from "./chapters.js";
import { renderFooter, renderKiro, renderTry, type FooterLink } from "./closing.js";
import { displayLines, headlineStats, renderHero, type Hero } from "./hero.js";
import { renderShell } from "./page.js";
import { recordedSession } from "./session.js";
import { computeStats, fraction, type ReportStats } from "./stats.js";
import type { ReportData } from "./types.js";

function counts(s: ReportStats): Hero["counts"] {
  const h = s.headline;
  return [fraction(h.scanRate), h.seedRate ? fraction(h.seedRate) : "?", h.chaos ? fraction(h.chaos) : "pending"];
}

function reportLede(s: ReportStats): string {
  const h = s.headline;
  const parts = [`This test failed ${h.scanRate.failures} of ${h.scanRate.runs} scan runs.`];
  if (h.seedRate) parts.push(`Under its possession seed it failed ${h.seedRate.failures} of ${h.seedRate.runs}.`);
  if (h.chaos) parts.push(`After the exorcism, ${h.chaos.failures} of ${h.chaos.runs} chaos seeds failed.`);
  else if (!h.seedRate) parts.push("Run <code>poltergeist possess --from-scan</code> to trap it.");
  return parts.join(" ");
}

const dateOf = (iso: string) => iso.slice(0, 10);

/** The séance record for one run: the scan, every possession, every exorcism. */
export function buildReport(data: ReportData): string {
  const stats = computeStats(data);
  const first = data.entries.find((e) => e.exorcism) ?? data.entries[0];
  const hero = renderHero({
    eyebrow: `Séance record · ${data.scan.root} · ${dateOf(data.generatedAt)}`,
    badge: data.demo ? "demo data" : undefined,
    lines: displayLines(stats.headline.entry?.possession.target.fullName ?? stats.headline.fallbackName),
    ledeHtml: reportLede(stats),
    stats: headlineStats(stats),
    counts: counts(stats),
  });
  const tryIt = first ? renderTry({
    title: `Replay this <em class="serif">séance</em>.`,
    lead: "Every number above was recorded by these commands. Run the exorcism again without spending credits: the stored fix is replayed.",
    command: `npx poltergeist exorcise ${first.slug} --dry-run`,
    recorded: recordedSession(data, first, `npx poltergeist scan --root ${data.scan.root} --runs ${data.scan.runs}`),
  }) : "";
  return renderShell({
    title: `POLTERGEIST · séance record · ${data.scan.root}`,
    description: `Haunted test report for ${data.scan.root}: ${stats.haunted} haunted tests, ${stats.possessed} possessed, ${stats.exorcised} exorcised.`,
    header: nav({ label: "Run the demo", href: "#try" }),
    main: [hero, renderDetect(data, stats), renderPossess(data), renderAutopsy(data), renderExorcise(data), renderProof(data), tryIt].join("\n"),
    footer: renderFooter(REPORT_LINKS),
  });
}

/** Where the project's pages will live. A link with no address yet is shown as plain text. */
export const REPORT_LINKS: FooterLink[] = [
  { label: "GitHub", href: "" },
  { label: "Kiro Power", href: "" },
  { label: "Write-up", href: "" },
  { label: "Video", href: "" },
];

/** The public landing page: the same system, one featured case from the bundled haunted-demo run. */
export function buildSite(data: ReportData): string {
  const stats = computeStats(data);
  const featured = stats.headline.entry;
  const focus: ReportData = { ...data, entries: featured ? [featured] : [] };
  const hero = renderHero({
    eyebrow: "The exorcist for flaky tests",
    lines: ["Catch", "the flake.", "Then prove", "it's gone."],
    ledeHtml: `A 1-in-30 ghost becomes a <strong>${stats.headline.seedRate ? fraction(stats.headline.seedRate) : "30/30"}</strong> bug you can replay. A Kiro agent fixes it, and six deterministic seals decide whether the fix ships.`,
    stats: headlineStats(stats),
    counts: counts(stats),
    link: { label: "Enter the séance (3D)", href: "seance.html" },
  });
  const tryIt = featured ? renderTry({
    title: `Try it in <em class="serif">thirty</em> seconds.`,
    lead: "Runs on the bundled haunted-demo: scan, possess, and a replayed exorcism. No credits, nothing leaves your machine.",
    command: "npx poltergeist demo",
    recorded: recordedSession(data, featured, "npx poltergeist demo --runs 30"),
  }) : "";
  return renderShell({
    title: "POLTERGEIST · the exorcist for flaky tests",
    description: "POLTERGEIST turns a 1-in-30 flaky test into a 30-in-30 bug, then proves the fix with six deterministic checks.",
    header: nav({ label: "Run the demo", href: "#try" }),
    main: [hero, renderDetect(data, stats), renderPossess(focus), renderAutopsy(focus), renderExorcise(focus), renderProof(focus), tryIt, renderKiro()].join("\n"),
    footer: renderFooter(REPORT_LINKS),
  });
}
