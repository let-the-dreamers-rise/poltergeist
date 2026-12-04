import type { ScanResult, ScanTest, Verdict } from "./scan.js";

export interface Style {
  color: boolean;
}

export const C = { candle: 214, haunt: 203, calm: 114, dim: 238, text: 252, mute: 244 };
export const fg = (s: Style, code: number, text: string, bold = false) =>
  s.color ? `\x1b[${bold ? "1;" : ""}38;5;${code}m${text}\x1b[0m` : text;

export const colorEnabled = (env: NodeJS.ProcessEnv = process.env, isTTY = Boolean(process.stdout.isTTY)) =>
  !("NO_COLOR" in env && env.NO_COLOR !== "") && (isTTY || (Boolean(env.FORCE_COLOR) && env.FORCE_COLOR !== "0"));

const strip = (s: Style, t: ScanTest) =>
  t.cells.map((c) => {
    if (c === "fail") return fg(s, C.haunt, "☠", true);
    if (c === "pass") return s.color ? fg(s, C.dim, "█") : "█";
    return s.color ? fg(s, C.dim, "·") : "·";
  }).join("");

const VERDICT_COLOR: Record<Verdict, number> = { STABLE: C.calm, HAUNTED: C.candle, POSSESSED: C.haunt };

const pad = (text: string, width: number) =>
  text.length > width ? text.slice(0, width - 1) + "…" : text.padEnd(width);

const pct = (rate: number) => `${(rate * 100).toFixed(1)}%`.padStart(6);

export function renderScan(result: ScanResult, style: Style): string {
  const nameWidth = Math.min(46, Math.max(10, ...result.tests.map((t) => t.name.length)));
  const stripWidth = result.runs;
  const lines: string[] = [];
  const title = ` POLTERGEIST · scan of ${result.root} · ${result.runs} runs `;
  lines.push(fg(style, C.candle, `┌${"─".repeat(title.length)}┐`));
  lines.push(fg(style, C.candle, `│${title}│`, true));
  lines.push(fg(style, C.candle, `└${"─".repeat(title.length)}┘`));
  lines.push("");
  lines.push(fg(style, C.mute, `${pad("TEST", nameWidth)}  ${pad("FLICKER", stripWidth)}  ${"RATE".padStart(6)}  VERDICT`));
  lines.push(fg(style, C.dim, `${"─".repeat(nameWidth)}  ${"─".repeat(stripWidth)}  ${"─".repeat(6)}  ${"─".repeat(9)}`));
  for (const t of result.tests) {
    const verdict = fg(style, VERDICT_COLOR[t.verdict], t.verdict, t.verdict !== "STABLE");
    lines.push(`${fg(style, C.text, pad(t.name, nameWidth))}  ${strip(style, t)}  ${pct(t.failureRate)}  ${verdict}`);
  }
  lines.push("");
  lines.push(summaryLine(result, style));
  return lines.join("\n");
}

export function summaryLine(result: ScanResult, style: Style): string {
  const count = (v: Verdict) => result.tests.filter((t) => t.verdict === v).length;
  const haunted = count("HAUNTED");
  const possessed = count("POSSESSED");
  const stable = count("STABLE");
  const text = `${haunted} haunted, ${possessed} possessed, ${stable} stable of ${result.tests.length} tests over ${result.runs} runs`;
  const bad = haunted + possessed > 0;
  return fg(style, bad ? C.haunt : C.calm, `${bad ? "✗" : "✓"} ${text}`, true);
}
