import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Target } from "../possess/types.js";
import { addWorktree, changesOutside, freeBranchName, git, linkNodeModules, projectPrefix, removeWorktree, repoRoot } from "./git.js";
import { buildPrompt, findKiroCli, runAgent } from "./kiro.js";
import type { CheckResult, ExorcismRecord, RateCheck, VerifyReport } from "./types.js";
import { checkE1, loadPossession, NOT_RUN, verifyFix, type VerifyOptions } from "./verify.js";

export const MAX_REVISIONS = 4;
export const RECORD_FILE = "exorcism.json";
export const PATCH_FILE = "exorcism.patch";
const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "cli.ts");

export interface ExorciseOptions {
  possessionDir: string;
  maxRevisions?: number;
  agentTimeoutMs?: number;
  verify?: Omit<VerifyOptions, "baseline">;
  log?: (line: string) => void;
}

export type Exorcism =
  | { exorcised: true; record: ExorcismRecord }
  | { exorcised: false; reason: string; failing: CheckResult[] };

/** Commits the worktree's changes on its branch. Falls back to a throwaway identity when git has none configured. */
async function commitAll(tree: string, message: string): Promise<void> {
  const configured = (await git(tree, ["config", "user.email"]).catch(() => "")).trim();
  const identity = configured ? [] : ["-c", "user.name=poltergeist", "-c", "user.email=poltergeist@localhost"];
  await git(tree, ["add", "-A"]);
  await git(tree, [...identity, "commit", "-m", message]);
}

/** Writes the patch and the record next to possession.json. */
function writeOutputs(dir: string, patch: string, record: ExorcismRecord): void {
  writeFileSync(path.join(dir, PATCH_FILE), patch);
  writeFileSync(path.join(dir, RECORD_FILE), JSON.stringify(record, null, 2) + "\n");
}

/** Commits the accepted fix on its branch, then writes exorcism.patch and exorcism.json next to possession.json. */
async function seal(tree: string, base: string, dir: string, fullName: string, record: ExorcismRecord): Promise<ExorcismRecord> {
  await commitAll(tree, `exorcise: ${fullName}`);
  writeOutputs(dir, await git(tree, ["diff", "--no-color", base, "HEAD"]), record);
  return record;
}

function recordOf(report: VerifyReport, run: { slug: string; branch: string; revisions: number; durationMs: number }): ExorcismRecord {
  return {
    version: 1, possession: run.slug, branch: run.branch, revisions: run.revisions, checks: report.checks,
    before: report.before, after: report.after, durationMs: run.durationMs,
    patch: PATCH_FILE, createdAt: new Date().toISOString(),
  };
}

/**
 * Exorcises one possession: a worktree on a new branch, up to `maxRevisions` calls to the Kiro agent,
 * and verify (E-1..E-6) after each. A failing check and its evidence go back to the agent.
 * On success the fix is committed on the branch and exorcism.patch / exorcism.json are written.
 */
export async function exorcise(opts: ExorciseOptions): Promise<Exorcism> {
  const log = opts.log ?? (() => undefined);
  const started = Date.now();
  const dir = path.resolve(opts.possessionDir);
  const { possession, autopsy } = loadPossession(dir);
  const possessionJson = readFileSync(path.join(dir, "possession.json"), "utf8");
  const slug = path.basename(dir);
  const kiro = findKiroCli();

  const project = path.resolve(possession.target.root);
  const repo = await repoRoot(project);
  const prefix = projectPrefix(repo, project);
  const base = (await git(repo, ["rev-parse", "HEAD"])).trim();
  const branch = await freeBranchName(repo, `exorcist/${slug}`);
  const tree = await addWorktree(repo, base, branch);
  let kept = false;
  try {
    linkNodeModules(repo, tree, prefix);
    const workdir = path.join(tree, prefix);
    log(`worktree ${tree} on branch ${branch} (base ${base.slice(0, 7)})`);

    const target: Target = { ...possession.target, root: workdir };
    const baseline: RateCheck = await checkE1(possession, target);
    log(`${baseline.id} ${baseline.pass ? "pass" : "FAIL"}: ${baseline.evidence}`);
    if (!baseline.pass) return { exorcised: false, reason: "the possession seed does not reproduce the failure, so there is nothing to exorcise", failing: [baseline] };

    const max = opts.maxRevisions ?? MAX_REVISIONS;
    const verifyCommand = `npx tsx "${CLI}" verify "${dir}"`;
    let rejected: CheckResult[] | undefined;
    for (let attempt = 1; attempt <= max; attempt++) {
      log(`revision ${attempt}/${max}: asking the exorcist agent`);
      const prompt = buildPrompt({ possession, possessionJson, autopsy, projectDir: workdir, verifyCommand, rejected });
      const run = await runAgent(kiro, prompt, tree, opts.agentTimeoutMs ?? 15 * 60_000);
      if (run.exitCode !== 0) log(`kiro-cli exited with ${run.exitCode}: ${run.output.trim().split("\n").slice(-3).join(" | ")}`);

      const outsideProject = await changesOutside(tree, prefix);
      const report: VerifyReport = await verifyFix({ possession, autopsy, workdir, base }, { ...opts.verify, baseline, outsideProject });
      for (const c of report.checks) log(`${c.id} ${c.pass ? "pass" : "FAIL"}: ${c.evidence}`);
      if (report.passed) {
        const record = await seal(tree, base, dir, possession.target.fullName, recordOf(report, { slug, branch, revisions: attempt, durationMs: Date.now() - started }));
        kept = true;
        return { exorcised: true, record };
      }
      rejected = report.checks.filter((c) => !c.pass && !c.evidence.startsWith(NOT_RUN));
    }
    return { exorcised: false, reason: `ghost too strong: still rejected after ${max} revisions`, failing: rejected ?? [] };
  } finally {
    await removeWorktree(repo, tree, prefix, kept ? undefined : branch);
  }
}

/** `--dry-run`: the stored exorcism, with no Kiro call and no test runs. */
export function replayExorcism(possessionDir: string): { record: ExorcismRecord; patch: string } {
  const file = path.join(possessionDir, RECORD_FILE);
  if (!existsSync(file)) {
    throw new Error(`${file} not found. Run "poltergeist exorcise ${possessionDir}" once with Kiro to record an exorcism, or use a possession directory that ships with one.`);
  }
  const record = JSON.parse(readFileSync(file, "utf8")) as ExorcismRecord;
  const patchFile = path.join(possessionDir, record.patch);
  if (!existsSync(patchFile)) throw new Error(`${patchFile} not found, but ${RECORD_FILE} refers to it.`);
  return { record, patch: readFileSync(patchFile, "utf8") };
}
