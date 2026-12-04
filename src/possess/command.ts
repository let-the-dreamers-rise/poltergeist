import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { ChaosVector } from "../chaos/index.js";
import { colorEnabled, C, fg } from "../scan/render.js";
import { scan, type ScanResult, type ScanTest } from "../scan/scan.js";
import { confirm, normalizeFile } from "./probe.js";
import { possess, POSSESSIONS_DIR } from "./possess.js";
import { renderHeader, renderPossession, renderStep, renderStrips, renderVerdict, strip } from "./render.js";
import type { Possession, Target } from "./types.js";

export const POSSESS_USAGE = `Usage: poltergeist possess (--file <test file> -t <test name> | --from-scan) [--root haunted-demo] [--seed 1] [--max-probes 60]`;
export const REPLAY_USAGE = `Usage: poltergeist replay <possession.json> [--runs 30]`;
export const DEFAULT_SCAN = path.join(".poltergeist", "scan.json");

const int = (flag: string, raw: string, min: number) => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${flag} must be an integer >= ${min}, got "${raw}"`);
  return n;
};

export function parsePossessArgs(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: "string" },
      file: { type: "string" },
      t: { type: "string", short: "t" },
      "from-scan": { type: "boolean", default: false },
      scan: { type: "string", default: DEFAULT_SCAN },
      seed: { type: "string", default: "1" },
      "max-probes": { type: "string", default: "60" },
      out: { type: "string", default: POSSESSIONS_DIR },
    },
  });
  if (!values["from-scan"] && !(values.file && values.t)) {
    throw new Error(`Give --file and -t, or --from-scan.\n${POSSESS_USAGE}`);
  }
  return {
    root: values.root, file: values.file, testName: values.t, fromScan: values["from-scan"]!, scanPath: values.scan!,
    fastCheckSeed: int("seed", values.seed!, 0), maxProbes: int("max-probes", values["max-probes"]!, 1), out: values.out!,
  };
}

export function readScan(scanPath: string): ScanResult {
  if (!existsSync(scanPath)) throw new Error(`${scanPath} not found. Run "poltergeist scan" first, or pass --file and -t.`);
  return JSON.parse(readFileSync(scanPath, "utf8")) as ScanResult;
}

/** The most haunted test: scan results are sorted with HAUNTED first, then by failure rate. */
export function mostHaunted(result: ScanResult): ScanTest {
  const top = result.tests[0];
  if (!top || top.verdict === "STABLE") throw new Error(`Nothing is haunted in ${result.root}: every test passed all ${result.runs} scan runs.`);
  return top;
}

const nameMatches = (t: ScanTest, target: Target) =>
  t.file === target.file && (t.name === target.name || t.name.endsWith(target.name));

/** Failure cells of the original, unconstrained runs: from scan.json when it has this test, else a fresh scan. */
async function beforeCells(target: Target, scanPath: string, onProgress: (done: number, total: number) => void): Promise<boolean[]> {
  const stored = existsSync(scanPath) ? readScan(scanPath) : undefined;
  let hit = stored && path.resolve(stored.root) === path.resolve(target.root) ? stored.tests.find((t) => nameMatches(t, target)) : undefined;
  if (!hit) {
    const fresh = await scan({ root: target.root, runs: 30, baseSeed: 1, file: target.file, onRun: onProgress });
    hit = fresh.tests.find((t) => nameMatches(t, target));
  }
  if (!hit) throw new Error(`"${target.name}" was not found in ${target.file}.`);
  return hit.cells.filter((c) => c !== "skip").map((c) => c === "fail");
}

function progress(label: string) {
  return (done: number, total: number) => {
    if (process.stderr.isTTY) process.stderr.write(`\r  ${label} ${done}/${total}`);
  };
}
const clearProgress = () => { if (process.stderr.isTTY) process.stderr.write("\r\x1b[K"); };

export async function possessCommand(argv: string[]): Promise<number> {
  const o = parsePossessArgs(argv);
  const style = { color: colorEnabled() };
  let root = o.root;
  let file = o.file;
  let name = o.testName;
  if (o.fromScan) {
    const scanned = readScan(o.scanPath);
    const top = mostHaunted(scanned);
    root ??= scanned.root;
    file = top.file;
    name = top.name;
  }
  root ??= "haunted-demo";
  const target: Target = { root, file: normalizeFile(file!, root), name: name! };

  console.log(renderHeader("possess", target.name, root, style));
  console.log(fg(style, C.mute, `\nsearching the chaos space with fast-check (seed ${o.fastCheckSeed}, up to ${o.maxProbes} probes)\n`));
  let prev: ChaosVector | undefined;
  const { possession: p, result, written } = await possess({
    target, fastCheckSeed: o.fastCheckSeed, maxProbes: o.maxProbes,
    onStep: (s) => { clearProgress(); console.log(renderStep(s.kind, s.vector, prev, s.probes, style)); prev = s.vector; },
    onConfirmRun: progress("confirming"),
  }, o.out);
  clearProgress();
  for (const note of result.notes) console.log(fg(style, C.candle, `  ! ${note}`));

  console.log(fg(style, C.mute, `\nconfirming the seed ${p.reproduction.runs} times, then comparing with the original runs\n`));
  const before = await beforeCells(target, o.scanPath, progress("scanning"));
  clearProgress();
  console.log(renderStrips(before, result.confirmation.cells, style));
  console.log(`\n${renderPossession(p, style)}`);
  console.log(`${fg(style, C.text, `failure          ${p.failure.message}`)}`);
  console.log(`\n${renderVerdict(result.confirmation, p.reproduction.meetsE1, style)}`);
  console.log(`\nwrote ${written.possession}\nwrote ${written.autopsy}\nreplay: ${p.replay}`);
  return p.reproduction.meetsE1 ? 0 : 1;
}

export async function replayPossessionCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { runs: { type: "string", default: "30" } } });
  const file = positionals[0];
  if (!file) throw new Error(REPLAY_USAGE);
  if (!existsSync(file)) throw new Error(`${file} not found.\n${REPLAY_USAGE}`);
  const p = JSON.parse(readFileSync(file, "utf8")) as Possession;
  const runs = int("runs", values.runs!, 1);
  const style = { color: colorEnabled() };

  console.log(renderHeader("replay", p.target.fullName, p.target.root, style));
  console.log(`\n${renderPossession(p, style)}\n`);
  const c = await confirm(p.target, p.vector, p.createdAt, runs, undefined, progress("replaying"));
  clearProgress();
  console.log(`${fg(style, C.mute, "replay")}  ${strip(c.cells, style)}  ${fg(style, C.haunt, `${c.failures} in ${c.runs}`, true)}`);
  const holds = c.failures >= Math.ceil((29 / 30) * runs);
  console.log(`\n${holds
    ? fg(style, C.haunt, `✗ POSSESSED: the seed still fails ${c.failures} of ${c.runs} runs`, true)
    : fg(style, C.calm, `✓ EXORCISED: the seed fails only ${c.failures} of ${c.runs} runs`, true)}`);
  return holds ? 0 : 1;
}
