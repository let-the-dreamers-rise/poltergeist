import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { DEFAULT_SCAN } from "../possess/command.js";
import { POSSESSIONS_DIR } from "../possess/possess.js";
import { C, colorEnabled, fg, type Style } from "../scan/render.js";
import { buildReport, buildSite } from "./build.js";
import { demoOptions, loadReportData, type LoadOptions } from "./data.js";
import { buildSeance } from "./seance.js";
import { computeStats } from "./stats.js";
import type { ReportData } from "./types.js";

export const REPORT_USAGE = `Usage: poltergeist report [--out report/index.html] [--scan .poltergeist/scan.json] [--possessions .poltergeist/possessions] [--demo] [--site]`;

export function parseReportArgs(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: "string" },
      scan: { type: "string" },
      possessions: { type: "string" },
      demo: { type: "boolean", default: false },
      site: { type: "boolean", default: false },
    },
  });
  return { out: values.out, scan: values.scan, possessions: values.possessions, demo: values.demo!, site: values.site! };
}

/** Which data to read. The landing page and `--demo` use the bundled fixtures; a bare `report` with no scan on disk falls back to them too. */
export function resolveSource(args: ReturnType<typeof parseReportArgs>, exists = existsSync): { options: LoadOptions; fellBack: boolean } {
  if (args.demo || args.site) return { options: demoOptions(), fellBack: false };
  const scanPath = args.scan ?? DEFAULT_SCAN;
  if (!args.scan && !exists(scanPath)) return { options: demoOptions(), fellBack: true };
  return { options: { scanPath, possessionsDir: args.possessions ?? POSSESSIONS_DIR }, fellBack: false };
}

export function writePage(html: string, out: string): void {
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, html);
}

export function renderSummary(data: ReportData, out: string, bytes: number, style: Style): string {
  const s = computeStats(data);
  const title = ` POLTERGEIST · report · ${data.scan.root} · ${data.scan.runs} runs `;
  const row = (label: string, value: string) => `  ${fg(style, C.mute, label.padEnd(12))} ${fg(style, C.text, value)}`;
  return [
    fg(style, C.candle, `┌${"─".repeat(title.length)}┐`),
    fg(style, C.candle, `│${title}│`, true),
    fg(style, C.candle, `└${"─".repeat(title.length)}┘`),
    "",
    row("scan", `${data.scan.tests.length} tests, ${s.haunted} haunted, ${s.stable} stable`),
    row("possessions", `${s.possessed} of ${s.haunted} haunted tests`),
    row("exorcisms", `${s.exorcised} sealed, ${s.possessed - s.exorcised} awaiting, ${s.weakened} tests weakened`),
    "",
    fg(style, C.calm, `✓ wrote ${out} (${(bytes / 1024).toFixed(0)} KB, one file, no network)`, true),
    fg(style, C.mute, `  ${pathToFileURL(path.resolve(out)).href}`),
  ].join("\n");
}

export async function reportCommand(argv: string[]): Promise<number> {
  const args = parseReportArgs(argv);
  const { options, fellBack } = resolveSource(args);
  const style = { color: colorEnabled() };
  if (fellBack) console.log(fg(style, C.mute, `${DEFAULT_SCAN} not found: building the example report from the bundled demo data.`));
  const data = loadReportData(options);
  const html = args.site ? buildSite(data) : buildReport(data);
  const out = args.out ?? (args.site ? path.join("site", "index.html") : path.join("report", "index.html"));
  writePage(html, out);
  console.log(renderSummary(data, out, Buffer.byteLength(html), style));
  if (args.site) {
    const seance = buildSeance(data);
    const seanceOut = path.join(path.dirname(out), "seance.html");
    writePage(seance, seanceOut);
    console.log(fg(style, C.calm, `✓ wrote ${seanceOut} (${(Buffer.byteLength(seance) / 1024).toFixed(0)} KB, the 3D séance, linked from the hero)`, true));
  }
  return 0;
}
