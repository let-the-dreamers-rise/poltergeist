import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { DEFAULT_SCAN, readScan } from "../possess/command.js";
import { renderHeader } from "../possess/render.js";
import type { Possession } from "../possess/types.js";
import { colorEnabled, C, fg, type Style } from "../scan/render.js";
import { parseDiff } from "./diff.js";
import { MAX_REVISIONS, exorcise, replayExorcism } from "./runner.js";
import { renderBeforeAfter, renderChecks, renderVerdict } from "./render.js";
import type { CheckResult, ExorcismRecord, VerifyReport } from "./types.js";
import { loadPossession, verifyFix, type Progress } from "./verify.js";

export const VERIFY_USAGE = `Usage: poltergeist verify <possession dir> [--workdir <project dir>] [--base <git ref>]`;
export const EXORCISE_USAGE = `Usage: poltergeist exorcise <possession dir> [--dry-run] [--max-revisions ${MAX_REVISIONS}] [--agent-timeout-min 15]`;

const possessionDirArg = (positionals: string[], usage: string): string => {
  const dir = positionals[0];
  if (!dir) throw new Error(usage);
  if (!existsSync(dir)) throw new Error(`${dir} not found.\n${usage}`);
  return dir;
};

/** Tests that scan.json lists as haunted, other than the one being exorcised. The full-suite check tolerates them. */
export function knownGhosts(p: Possession, scanPath = DEFAULT_SCAN): Set<string> {
  if (!existsSync(scanPath)) return new Set();
  const scanned = readScan(scanPath);
  if (path.resolve(scanned.root) !== path.resolve(p.target.root)) return new Set();
  return new Set(
    scanned.tests
      .filter((t) => t.verdict !== "STABLE" && !(t.file === p.target.file && p.target.fullName.endsWith(t.name)))
      .map((t) => `${t.file}::${t.name}`),
  );
}

function progress(): Progress {
  return (label, done, total) => {
    if (process.stderr.isTTY) process.stderr.write(done === total ? "\r\x1b[K" : `\r  ${label} ${done}/${total}`);
  };
}

function print(style: Style, p: Possession, verb: "verify" | "exorcise"): void {
  console.log(renderHeader(verb, p.target.fullName, p.target.root, style));
  console.log("");
}

export async function verifyCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: { workdir: { type: "string" }, base: { type: "string", default: "HEAD" } },
  });
  const dir = possessionDirArg(positionals, VERIFY_USAGE);
  const { possession, autopsy } = loadPossession(dir);
  const style = { color: colorEnabled() };
  const workdir = path.resolve(values.workdir ?? possession.target.root);
  if (!existsSync(workdir)) throw new Error(`${workdir} not found. Pass --workdir <project dir with the fix applied>.`);
  print(style, possession, "verify");
  console.log(fg(style, C.mute, `checking the fix in ${workdir} against ${values.base}\n`));
  const report = await verifyFix({ possession, autopsy, workdir: realpathSync.native(workdir), base: values.base! }, { knownGhosts: knownGhosts(possession), onProgress: progress() });
  printReport(report, style);
  return report.passed ? 0 : 1;
}

function printReport(report: VerifyReport, style: Style): void {
  console.log(renderChecks(report.checks, style));
  console.log(`\n${renderBeforeAfter(report, style)}`);
  console.log(`\n${renderVerdict(report.passed, report.checks.filter((c) => !c.pass), style)}`);
}

function patchFiles(patch: string): string {
  const files = parseDiff(patch).map((f) => f.path);
  return files.length ? files.join(", ") : "no files";
}

function printRecord(record: ExorcismRecord, patch: string, style: Style): void {
  console.log(renderChecks(record.checks, style));
  console.log(`\n${renderBeforeAfter(record, style)}`);
  console.log(fg(style, C.mute, `patch    ${record.patch}: ${patchFiles(patch)}`));
  console.log(fg(style, C.mute, `branch   ${record.branch}`));
  console.log(fg(style, C.mute, `revisions ${record.revisions}   duration ${(record.durationMs / 1000).toFixed(1)}s`));
  console.log(`\n${renderVerdict(record.checks.every((c) => c.pass), record.checks.filter((c) => !c.pass), style)}`);
}

function printFailure(reason: string, failing: CheckResult[], style: Style): void {
  console.log(fg(style, C.haunt, `â˜  ${reason}`, true));
  for (const c of failing) console.log(fg(style, C.mute, `  ${c.id}: ${c.evidence}`));
}

export async function exorciseCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      "max-revisions": { type: "string", default: String(MAX_REVISIONS) },
      "agent-timeout-min": { type: "string", default: "15" },
    },
  });
  const dir = possessionDirArg(positionals, EXORCISE_USAGE);
  const { possession } = loadPossession(dir);
  const style = { color: colorEnabled() };
  print(style, possession, "exorcise");

  if (values["dry-run"]) {
    console.log(fg(style, C.mute, "dry run: replaying the stored exorcism, no Kiro call, no test runs\n"));
    const { record, patch } = replayExorcism(dir);
    printRecord(record, patch, style);
    return record.checks.every((c) => c.pass) ? 0 : 1;
  }

  const int = (flag: string, raw: string) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) throw new Error(`--${flag} must be an integer >= 1, got "${raw}"`);
    return n;
  };
  const outcome = await exorcise({
    possessionDir: dir,
    maxRevisions: int("max-revisions", values["max-revisions"]!),
    agentTimeoutMs: int("agent-timeout-min", values["agent-timeout-min"]!) * 60_000,
    verify: { knownGhosts: knownGhosts(possession), onProgress: progress() },
    log: (line) => console.log(fg(style, C.mute, `  ${line}`)),
  });
  console.log("");
  if (!outcome.exorcised) {
    printFailure(outcome.reason, outcome.failing, style);
    return 1;
  }
  const { record } = outcome;
  printRecord(record, replayExorcism(dir).patch, style);
  return 0;
}
