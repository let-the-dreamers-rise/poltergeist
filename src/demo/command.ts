import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { exorciseCommand } from "../exorcist/command.js";
import { possessCommand, readScan } from "../possess/command.js";
import { slugify } from "../possess/possess.js";
import { reportCommand } from "../report/command.js";
import { DEMO_DIR } from "../report/data.js";
import { scanCommand } from "../scan/command.js";
import { C, colorEnabled, fg } from "../scan/render.js";
import type { ScanResult, ScanTest } from "../scan/scan.js";

export const DEMO_USAGE = `Usage: poltergeist demo [--runs 12]`;
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RECORDED = path.join(DEMO_DIR, "possessions");
export const REPORT_FILE = path.join("report", "index.html");
/** Everything one demo run writes. It is wiped first, so the report shows this run and nothing older. */
const STATE = path.join(".poltergeist", "demo");
const SCAN_FILE = path.join(STATE, "scan.json");
const POSSESSIONS = path.join(STATE, "possessions");

/** The haunted-demo to run on: `./haunted-demo` when the user has cloned the repo, else the copy bundled in the package. */
export function demoRoot(cwd = process.cwd(), exists = existsSync): string {
  return exists(path.join(cwd, "haunted-demo")) ? "haunted-demo" : path.join(PACKAGE_ROOT, "haunted-demo");
}

/**
 * The test to possess: the most haunted one, or when it has no recorded exorcism to replay,
 * the most haunted one that has. Without any recorded one, the most haunted test still gets possessed.
 */
export function pickTarget(result: ScanResult, hasRecording: (t: ScanTest) => boolean): ScanTest {
  const haunted = result.tests.filter((t) => t.verdict !== "STABLE");
  const top = haunted[0];
  if (!top) {
    throw new Error(`Nothing haunted in ${result.runs} runs of ${result.root}. Try more runs: poltergeist demo --runs 30`);
  }
  return hasRecording(top) ? top : haunted.find(hasRecording) ?? top;
}

const recordingDir = (t: ScanTest) => path.join(RECORDED, slugify(t.file, t.name));

function step(n: number, title: string): void {
  const style = { color: colorEnabled() };
  console.log(`\n${fg(style, C.candle, `${n}/4  ${title}`, true)}\n`);
}

/** scan -> possess -> exorcise --dry-run -> report, on haunted-demo, with no Kiro call. */
export async function demoCommand(argv: string[]): Promise<number> {
  const { values } = parseArgs({ args: argv, options: { runs: { type: "string", default: "12" } } });
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1) throw new Error(`--runs must be an integer >= 1, got "${values.runs}"\n${DEMO_USAGE}`);
  const style = { color: colorEnabled() };
  const root = demoRoot();
  rmSync(STATE, { recursive: true, force: true });

  step(1, `scan: ${runs} runs of the suite, each under its own chaos seed`);
  if (await scanCommand(["--root", root, "--runs", String(runs), "--out", SCAN_FILE]) !== 0) return 1;

  const target = pickTarget(readScan(SCAN_FILE), (t) => existsSync(path.join(recordingDir(t), "exorcism.json")));
  step(2, `possess: trapping "${target.name}"`);
  if (await possessCommand(["--root", root, "--file", target.file, "-t", target.name, "--scan", SCAN_FILE, "--out", POSSESSIONS]) !== 0) return 1;

  const dir = path.join(POSSESSIONS, slugify(target.file, target.name));
  const recorded = recordingDir(target);
  step(3, "exorcise --dry-run: replaying a recorded exorcism, no credits spent");
  if (!existsSync(recorded)) {
    console.log(fg(style, C.mute, `No exorcism is recorded for this ghost. With Kiro installed: npx poltergeist exorcise ${dir.split(path.sep).join("/")}`));
  } else {
    for (const file of ["exorcism.json", "exorcism.patch"]) cpSync(path.join(recorded, file), path.join(dir, file));
    if (await exorciseCommand([dir, "--dry-run"]) !== 0) return 1;
  }

  step(4, "report: the séance record");
  await reportCommand(["--scan", SCAN_FILE, "--possessions", POSSESSIONS]);
  console.log(`\n${fg(style, C.calm, `Open ${REPORT_FILE} in a browser.`, true)}`);
  return 0;
}
