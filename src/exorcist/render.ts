import { C, fg, type Style } from "../scan/render.js";
import type { CheckResult, VerifyReport } from "./types.js";

export const RULES: Record<CheckResult["id"], string> = {
  "E-1": "seed reproduces before the fix",
  "E-2": "seed passes after the fix",
  "E-3": "500 chaos seeds + full suite",
  "E-4": "test not weakened",
  "E-5": "only autopsy files touched",
  "E-6": "regression test pins the seed",
};

/** The canon table: one row per seal, evidence on indented lines below. */
export function renderChecks(checks: CheckResult[], style: Style): string {
  const width = Math.max(...Object.values(RULES).map((r) => r.length));
  const lines = [
    fg(style, C.mute, `${"CHECK".padEnd(5)}  ${"RULE".padEnd(width)}  RESULT`),
    fg(style, C.dim, `${"─".repeat(5)}  ${"─".repeat(width)}  ${"─".repeat(6)}`),
  ];
  for (const c of checks) {
    const mark = c.pass ? fg(style, C.calm, "✓ pass", true) : fg(style, C.haunt, "✗ FAIL", true);
    lines.push(`${fg(style, C.candle, c.id.padEnd(5), true)}  ${fg(style, C.text, RULES[c.id].padEnd(width))}  ${mark}`);
    lines.push(fg(style, C.mute, `       ${c.evidence}`));
  }
  return lines.join("\n");
}

export const rate = (r: { failures: number; runs: number }) => `${r.failures}/${r.runs} (${((r.failures / r.runs) * 100).toFixed(1)}%)`;

export function renderBeforeAfter(report: Pick<VerifyReport, "before" | "after">, style: Style): string {
  return `${fg(style, C.mute, "seed failure rate")}  ${fg(style, C.haunt, rate(report.before), true)} ${fg(style, C.mute, "→")} ${fg(style, C.calm, rate(report.after), true)}`;
}

export function renderVerdict(passed: boolean, failing: CheckResult[], style: Style): string {
  return passed
    ? fg(style, C.calm, "✓ EXORCISED: all six seals hold", true)
    : fg(style, C.haunt, `☠ NOT EXORCISED: ${failing.map((c) => c.id).join(", ")} failed`, true);
}
