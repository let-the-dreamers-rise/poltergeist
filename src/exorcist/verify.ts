import fc from "fast-check";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { rerunOnHarnessError, runUnderChaos, type ChaosVector } from "../chaos/index.js";
import { MAX_CONCURRENT_RUNS } from "../chaos/limiter.js";
import { chaosVectorArbitrary } from "../possess/arbitrary.js";
import { confirm, probe } from "../possess/probe.js";
import { E1_RUNS, minFailuresForE1 } from "../possess/search.js";
import type { Possession, Target } from "../possess/types.js";
import { readJsonFile } from "../util.js";
import { parseDiff, type FileDiff } from "./diff.js";
import { addWorktree, diffSince, linkNodeModules, projectPrefix, removeWorktree, repoRoot, showAtRef } from "./git.js";
import { allowedFiles, autopsyFiles, outOfScope, POSSESSED_TEST } from "./scope.js";
import type { CheckId, CheckResult, RateCheck, VerifyReport } from "./types.js";
import { findWeakening } from "./weaken.js";

export const SEED_RUNS = E1_RUNS;
export const CHAOS_RUNS = 500;
export const REGRESSION_TEST_BUDGET_MS = 2000;

export type Progress = (label: string, done: number, total: number) => void;

const result = (id: CheckId, pass: boolean, evidence: string): CheckResult => ({ id, pass, evidence });
const rateCheck = (id: CheckId, pass: boolean, failures: number, runs: number, evidence: string): RateCheck =>
  ({ id, pass, evidence, failures, runs });
const message = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n")[0]!;

/** E-1: before the fix, the possession seed fails at least 29 of 30 runs. `target` points at the unfixed tree. */
export async function checkE1(p: Possession, target: Target, runs = SEED_RUNS, onRun?: (done: number, total: number) => void): Promise<RateCheck> {
  try {
    const c = await confirm(target, p.vector, p.createdAt, runs, undefined, onRun);
    const need = minFailuresForE1(runs);
    return rateCheck("E-1", c.failures >= need, c.failures, c.runs, `seed fails ${c.failures} of ${c.runs} runs before the fix (needs ${need})`);
  } catch (err) {
    return rateCheck("E-1", false, 0, runs, `could not replay the seed on the unfixed tree: ${message(err)}`);
  }
}

/** E-2: after the fix, the possession seed passes every run. `target` points at the fixed tree. */
export async function checkE2(p: Possession, target: Target, runs = SEED_RUNS, onRun?: (done: number, total: number) => void): Promise<RateCheck> {
  try {
    const c = await confirm(target, p.vector, p.createdAt, runs, undefined, onRun);
    return rateCheck("E-2", c.failures === 0, c.failures, c.runs, `seed fails ${c.failures} of ${c.runs} runs after the fix (needs 0)${c.message ? `: ${c.message.split("\n")[0]}` : ""}`);
  } catch (err) {
    return rateCheck("E-2", false, runs, runs, `could not replay the seed on the fixed tree: ${message(err)}`);
  }
}

export interface E3Options {
  /** Random chaos vectors to try. The canon says 500. */
  vectors?: number;
  /** Seed for drawing the vectors. Random by default; the evidence prints it so a failure can be redrawn. */
  sampleSeed?: number;
  /** `file::test name` of tests the full suite may fail: other ghosts that have their own possession. */
  knownGhosts?: Set<string>;
  onProgress?: Progress;
}

/** Runs the vectors in batches sized to the shared process limiter, so the next batch starts as soon as the previous ends. */
async function runVectors(target: Target, vectors: ChaosVector[], now: number, onProgress?: Progress): Promise<number> {
  const batch = MAX_CONCURRENT_RUNS * 2;
  let failures = 0;
  for (let i = 0; i < vectors.length; i += batch) {
    const results = await Promise.all(vectors.slice(i, i + batch).map((v) => probe(target, v, now)));
    failures += results.filter((r) => r.failed).length;
    onProgress?.("chaos seeds", Math.min(i + batch, vectors.length), vectors.length);
  }
  return failures;
}

/** E-3: after the fix, 500 random chaos vectors pass, and so does the full original suite. */
export async function checkE3(target: Target, opts: E3Options = {}): Promise<CheckResult> {
  const count = opts.vectors ?? CHAOS_RUNS;
  const sampleSeed = opts.sampleSeed ?? Math.floor(Math.random() * 2 ** 31);
  const now = Date.now();
  try {
    const vectors = fc.sample(chaosVectorArbitrary(now), { numRuns: count, seed: sampleSeed });
    const failures = await runVectors(target, vectors, now, opts.onProgress);
    const suite = await rerunOnHarnessError(() => runUnderChaos(undefined, undefined, undefined, { root: target.root, timeoutMs: 120_000 }));
    const ignored = suite.tests.filter((t) => t.status === "failed" && opts.knownGhosts?.has(`${t.file}::${t.name}`));
    const broken = suite.tests.filter((t) => t.status === "failed" && !ignored.includes(t));
    const ghostNote = ignored.length ? `, ${ignored.length} other known ghost${ignored.length === 1 ? "" : "s"} ignored` : "";
    const detail = `${count} chaos vectors: ${failures} failed (sample seed ${sampleSeed}); full suite: ${suite.tests.length} tests, ${broken.length} failed${ghostNote}`;
    const names = broken.map((t) => `${t.file} > ${t.name}`).join("; ");
    return result("E-3", failures === 0 && broken.length === 0 && suite.tests.length > 0, broken.length ? `${detail}; failing: ${names}` : detail);
  } catch (err) {
    return result("E-3", false, `could not run the chaos seeds (a harness error, not a test failure): ${message(err)}`);
  }
}

/** E-4: the diff does not delete or loosen an assertion, add skip/only/retry, or raise a timeout. */
export function checkE4(diff: FileDiff[]): CheckResult {
  const problems = findWeakening(diff);
  return result("E-4", problems.length === 0, problems.length ? problems.join("; ") : `no assertion removed or loosened, no skip, retry or longer timeout in ${diff.length} changed file${diff.length === 1 ? "" : "s"}`);
}

/** E-5: only autopsy-named files (and what they import), plus the new regression test, changed. */
export function checkE5(diff: FileDiff[], allowed: Set<string>, outsideProject: string[] = []): CheckResult {
  const outside = outOfScope(diff.map((f) => f.path), allowed);
  const problems = [
    ...(outside.length ? [`touched files the autopsy does not name: ${outside.join(", ")}`] : []),
    ...(outsideProject.length ? [`touched files outside the project directory: ${outsideProject.join(", ")}`] : []),
  ];
  return result("E-5", problems.length === 0, problems.length
    ? problems.join("; ")
    : `changed ${diff.map((f) => f.path).join(", ") || "nothing"}; all inside the autopsy scope`);
}

/** The seed values a regression test must contain for the vector to be pinned. Empty when the vector has none to pin. */
export function requiredPins(v: ChaosVector): Array<{ label: string; found: (source: string) => boolean }> {
  const pins: Array<{ label: string; found: (source: string) => boolean }> = [];
  if (v.randomSeed) pins.push({ label: `random seed ${v.randomSeed}`, found: (s) => s.includes(String(v.randomSeed)) });
  const seeded = v.shuffleOrder || v.timerJitterMs !== undefined || v.fetchLatencyMs !== undefined;
  if (v.seed && seeded) pins.push({ label: `seed ${v.seed}`, found: (s) => s.includes(String(v.seed)) });
  if (v.clockOffsetMs !== undefined) pins.push({ label: "a fixed clock", found: (s) => /setSystemTime|useFakeTimers|new Date\(\s*["'`\d]|Date\.UTC/.test(s) });
  return pins;
}

/** E-6: a regression test pins the possession seed, passes, and runs in under 2 seconds. */
export async function checkE6(p: Possession, diff: FileDiff[], target: Target): Promise<CheckResult> {
  const added = diff.filter((f) => f.status === "added" && POSSESSED_TEST.test(f.path));
  if (added.length === 0) return result("E-6", false, "no new *.possessed.test.ts regression test");
  try {
    const notes: string[] = [];
    for (const file of added) {
      const missing = requiredPins(p.vector).filter((pin) => !pin.found(file.added.join("\n")));
      if (missing.length) return result("E-6", false, `${file.path} does not pin ${missing.map((m) => m.label).join(", ")}`);
      const run = await runUnderChaos(file.path, undefined, undefined, { root: target.root, pool: "threads" });
      const failed = run.tests.filter((t) => t.status === "failed");
      if (run.tests.length === 0 || failed.length) {
        return result("E-6", false, `${file.path} ${run.tests.length === 0 ? "ran no tests" : `fails: ${failed.map((t) => t.name).join(", ")}`}`);
      }
      const ms = Math.round(run.tests.reduce((sum, t) => sum + (t.durationMs ?? 0), 0));
      if (ms >= REGRESSION_TEST_BUDGET_MS) return result("E-6", false, `${file.path} took ${ms} ms (budget ${REGRESSION_TEST_BUDGET_MS} ms)`);
      notes.push(`${file.path} pins ${requiredPins(p.vector).map((x) => x.label).join(", ") || "no seed values"} and runs in ${ms} ms`);
    }
    return result("E-6", true, notes.join("; "));
  } catch (err) {
    return result("E-6", false, `could not run the regression test: ${message(err)}`);
  }
}

export interface VerifyContext {
  possession: Possession;
  autopsy: string;
  /** Project directory with the fix applied. */
  workdir: string;
  /** Git ref of the unfixed tree. */
  base: string;
}

export interface VerifyOptions extends E3Options {
  /** A finished E-1 for this possession, so revisions do not replay the unfixed tree again. */
  baseline?: RateCheck;
  seedRuns?: number;
  /** Repository-relative files changed outside the project directory (the agent works in a worktree of the whole repository). */
  outsideProject?: string[];
}

/** E-1 on a clean checkout of `base`. */
export async function baselineCheck(ctx: Pick<VerifyContext, "possession" | "workdir" | "base">, onProgress?: Progress, runs = SEED_RUNS): Promise<RateCheck> {
  const repo = await repoRoot(ctx.workdir);
  const prefix = projectPrefix(repo, ctx.workdir);
  const tree = await addWorktree(repo, ctx.base);
  try {
    linkNodeModules(repo, tree, prefix);
    const target = { ...ctx.possession.target, root: path.join(tree, prefix) };
    return await checkE1(ctx.possession, target, runs, (d, t) => onProgress?.("seed before fix", d, t));
  } finally {
    await removeWorktree(repo, tree, prefix);
  }
}

export const NOT_RUN = "not run:";
const skipped = (id: CheckId, why: string) => result(id, false, `${NOT_RUN} ${why}`);

/**
 * Runs E-1..E-6. The cheap static checks (E-4, E-5) and the regression test (E-6) go first;
 * if any of them rejects the fix, the slow seed and chaos runs are skipped.
 */
export async function verifyFix(ctx: VerifyContext, opts: VerifyOptions = {}): Promise<VerifyReport> {
  const { possession: p } = ctx;
  const runs = opts.seedRuns ?? SEED_RUNS;
  const target: Target = { ...p.target, root: ctx.workdir };
  const diff = parseDiff(await diffSince(ctx.workdir, ctx.base));
  const named = autopsyFiles(ctx.autopsy, p.target.file);
  const read = (f: string) => showAtRef(ctx.workdir, ctx.base, f);
  const baseFiles = new Map<string, string | undefined>();
  for (const f of named) baseFiles.set(f, await read(f));
  const allowed = allowedFiles(named, (f) => baseFiles.get(f), (f) => existsSync(path.join(ctx.workdir, f)));

  const e4 = checkE4(diff);
  const e5 = checkE5(diff, allowed, opts.outsideProject);
  const e6 = await checkE6(p, diff, target);
  const early = [e4, e5, e6].filter((c) => !c.pass);

  let e1: RateCheck;
  let e2: RateCheck;
  let e3: CheckResult;
  if (early.length) {
    const why = `${early.map((c) => c.id).join(", ")} rejected the fix`;
    e1 = opts.baseline ?? rateCheck("E-1", false, 0, runs, `${NOT_RUN} ${why}`);
    e2 = rateCheck("E-2", false, 0, runs, `${NOT_RUN} ${why}`);
    e3 = skipped("E-3", why);
  } else {
    e1 = opts.baseline ?? await baselineCheck(ctx, opts.onProgress, runs);
    e2 = await checkE2(p, target, runs, (d, t) => opts.onProgress?.("seed after fix", d, t));
    e3 = await checkE3(target, opts);
  }
  const checks = [e1, e2, e3, e4, e5, e6];
  return {
    checks,
    before: { failures: e1.failures, runs: e1.runs },
    after: { failures: e2.failures, runs: e2.runs },
    passed: checks.every((c) => c.pass),
  };
}

export function loadPossession(dir: string): { possession: Possession; autopsy: string } {
  const hint = "Pass a possession directory such as .poltergeist/possessions/<slug>.";
  const autopsyFile = path.join(dir, "autopsy.md");
  if (!existsSync(autopsyFile)) throw new Error(`${autopsyFile} not found. ${hint}`);
  return { possession: readJsonFile<Possession>(path.join(dir, "possession.json"), hint), autopsy: readFileSync(autopsyFile, "utf8") };
}
