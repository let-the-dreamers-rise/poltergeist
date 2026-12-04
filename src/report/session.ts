import { renderBeforeAfter, renderChecks, renderVerdict } from "../exorcist/render.js";
import { renderHeader, renderPossession } from "../possess/render.js";
import { renderScan } from "../scan/render.js";
import { isExorcised } from "./stats.js";
import type { PossessionEntry, ReportData } from "./types.js";

const plain = { color: false };

/** How a new user runs the CLI. The npm name `poltergeist` belongs to another package, so pages point at the GitHub repo. */
export const CLI = "npx -y github:let-the-dreamers-rise/poltergeist";

/** What the terminal printed for one case, rebuilt from the records with the CLI's own renderers (no colour). */
export function recordedSession(data: ReportData, entry: PossessionEntry, command: string): string[] {
  const p = entry.possession;
  const lines = [`$ ${command}`, ...renderScan(data.scan, plain).split("\n"), "", `$ ${CLI} possess --file ${p.target.file} -t "${p.target.name}"`];
  lines.push(...renderHeader("possess", p.target.fullName, p.target.root, plain).split("\n"), "");
  lines.push(renderPossession(p, plain), `✗ POSSESSED: the seed fails ${p.reproduction.failures} of ${p.reproduction.runs} runs (E-1 ${p.reproduction.meetsE1 ? "met" : "not met"})`, "");
  if (entry.exorcism) {
    const { record } = entry.exorcism;
    lines.push(`$ ${CLI} exorcise ${entry.slug} --dry-run`, renderChecks(record.checks, plain), "", renderBeforeAfter(record, plain), "");
    lines.push(renderVerdict(isExorcised(entry), record.checks.filter((c) => !c.pass), plain));
  }
  return lines.flatMap((l) => l.split("\n"));
}
