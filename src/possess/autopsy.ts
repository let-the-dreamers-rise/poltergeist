import { readFileSync } from "node:fs";
import path from "node:path";
import type { ChaosVector } from "../chaos/index.js";
import type { Frame, Possession } from "./types.js";

/** One line per switched-on perturbation, in the order they act on a run. */
export function describePerturbations(vector: ChaosVector, createdAt: number): string[] {
  const out: string[] = [];
  out.push(vector.shuffleOrder ? `test order shuffled with seed ${vector.seed}` : "test order pinned to the order in the file");
  if (vector.clockOffsetMs !== undefined) {
    const t = new Date(createdAt + vector.clockOffsetMs);
    const hhmm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    out.push(`clock shifted so the run starts at ${hhmm} local time`);
  }
  if (vector.timerJitterMs !== undefined) out.push(`timers and setImmediate delayed by up to ${vector.timerJitterMs} ms (seed ${vector.seed})`);
  if (vector.fetchLatencyMs) out.push(`fetch delayed by ${vector.fetchLatencyMs[0]} to ${vector.fetchLatencyMs[1]} ms`);
  if (vector.randomSeed !== undefined) out.push(`Math.random seeded with ${vector.randomSeed}`);
  return out;
}

function sourceLine(root: string, frame: Frame): string | undefined {
  try {
    return readFileSync(path.join(root, frame.file), "utf8").split(/\r?\n/)[frame.line - 1]?.trim();
  } catch {
    return undefined;
  }
}

const code = (text: string | undefined) => (text ? ` \`${text}\`` : "");

/** Markdown autopsy: the race as a timeline (perturbation, then line, then assertion), plus the files involved. */
export function renderAutopsy(p: Possession): string {
  const { root, file } = p.target;
  const { failure, reproduction } = p;
  const inTest = failure.frames.find((f) => f.file === file);
  const inApp = failure.frames.find((f) => f.file !== file);
  const steps: string[] = [];
  const perturbations = describePerturbations(p.vector, p.createdAt);
  steps.push(`**Perturbations active.**${perturbations.map((x) => `\n   - ${x}`).join("")}`);
  if (inApp) {
    steps.push(`**Code reached.** \`${inApp.file}:${inApp.line}\`${code(sourceLine(root, inApp))}`);
  }
  const where = inTest ? `\`${inTest.file}:${inTest.line}\`${code(sourceLine(root, inTest))}` : `\`${file}\``;
  const what = failure.expected !== undefined
    ? `expected ${failure.expected}, actual ${failure.actual}`
    : failure.message;
  steps.push(`**${failure.kind === "assertion" ? "Assertion failed" : "Test threw"}.** ${where}\n   - ${what}`);

  const files = [...new Set(failure.frames.map((f) => f.file))];
  return [
    `# Autopsy: ${p.target.fullName}`,
    "",
    `Test file: \`${file}\`. The possession seed fails ${reproduction.failures} of ${reproduction.runs} runs.`,
    `Replay: \`${p.replay}\``,
    "",
    "## Timeline",
    "",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    "## Failure message",
    "",
    "```",
    failure.message,
    "```",
    "",
    "## Files involved",
    "",
    ...(files.length ? files.map((f) => `- \`${f}\``) : ["- (no project frames in the stack trace)"]),
    "",
  ].join("\n");
}
