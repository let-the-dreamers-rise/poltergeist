import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EngineUnavailableError } from "./engine.js";
import { limited } from "./limiter.js";
import { runInPool } from "./pool.js";
import { CHAOS_CONFIG, findBaseConfig, findVitestBin } from "./project.js";
import { BASE_CONFIG_ENV, CHAOS_ENV, type ChaosVector } from "./types.js";

export interface TestOutcome {
  /** Test file, relative to the root, with forward slashes. */
  file: string;
  /** Full name: describe titles + test title. */
  name: string;
  status: "passed" | "failed" | "skipped";
  message?: string;
  /** Time Vitest measured for the test itself, without start-up. */
  durationMs?: number;
}

export interface ChaosRun {
  tests: TestOutcome[];
  allPassed: boolean;
  exitCode: number | null;
}

export interface RunOptions {
  /** Project root to run in (default: process.cwd()). */
  root?: string;
  timeoutMs?: number;
  /** Vitest worker pool. Threads start much faster than forks, which matters when a search needs many runs. */
  pool?: "threads" | "forks";
  /** Someone is waiting on this run right now: run it ahead of queued speculative runs. */
  urgent?: boolean;
}

/** Set to "process" to run every test run in its own Vitest process, as before the in-process engine. */
export const ENGINE_ENV = "POLTERGEIST_ENGINE";
let engineBroken = false;
const engineWanted = () => !engineBroken && process.env[ENGINE_ENV] !== "process";

/** Vitest itself failed (timed out, crashed, wrote no report), so the run says nothing about the test. */
export class HarnessError extends Error {}

/** Runs `task` again when Vitest itself fails (a timeout or crash under load). A failing test is a result, never retried. */
export async function rerunOnHarnessError<T>(task: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (err) {
      if (!(err instanceof HarnessError) || attempt >= attempts) throw err;
    }
  }
}

const tail = (text: string) => text.trim().split("\n").slice(-3).join(" | ");

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const runOf = (tests: TestOutcome[], exitCode: number | null): ChaosRun =>
  ({ tests, allPassed: tests.length > 0 && tests.every((t) => t.status !== "failed"), exitCode });

/** Reads Vitest's JSON report into outcomes, with file paths relative to `root`. */
function parseJsonReport(file: string, root: string): TestOutcome[] {
  const json = JSON.parse(readFileSync(file, "utf8"));
  const tests: TestOutcome[] = [];
  for (const f of json.testResults ?? []) {
    const rel = path.relative(root, f.name).split(path.sep).join("/");
    for (const a of f.assertionResults ?? []) {
      tests.push({
        file: rel,
        name: a.fullName ?? [...(a.ancestorTitles ?? []), a.title].join(" "),
        status: a.status === "passed" ? "passed" : a.status === "failed" ? "failed" : "skipped",
        message: a.failureMessages?.[0],
        durationMs: a.duration ?? undefined,
      });
    }
  }
  return tests;
}

/** One fresh `vitest run` process with the JSON reporter. */
async function runInProcess(root: string, testFile: string | undefined, testName: string | undefined, vector: ChaosVector | undefined, opts: RunOptions): Promise<ChaosRun> {
  const tmp = mkdtempSync(path.join(tmpdir(), "poltergeist-"));
  const out = path.join(tmp, "result.json");
  const args = [findVitestBin(root), "run", "--root", root, "--reporter=json", `--outputFile=${out}`];
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env[CHAOS_ENV];
  delete env[BASE_CONFIG_ENV];
  if (vector) {
    args.push("--config", CHAOS_CONFIG);
    env[CHAOS_ENV] = JSON.stringify(vector);
    const base = findBaseConfig(root);
    if (base) env[BASE_CONFIG_ENV] = base;
  }
  if (opts.pool) args.push(`--pool=${opts.pool}`);
  if (testFile) args.push(testFile);
  if (testName) args.push("-t", escapeRe(testName));

  try {
    let stderrText = "";
    const exitCode = await limited(() => new Promise<number | null>((resolve, reject) => {
      const timeout = opts.timeoutMs ?? 60_000;
      const child = execFile(process.execPath, args, { cwd: root, env, timeout, maxBuffer: 64 << 20 },
        (err, _stdout, stderr) => {
          if (err && (err as { killed?: boolean }).killed) return reject(new HarnessError(`vitest timed out after ${timeout / 1000} s in ${root}\n${stderr}`));
          stderrText = String(stderr);
          resolve(child.exitCode);
        });
    }));
    if (!existsSync(out)) throw new HarnessError(`Vitest produced no JSON report (exit ${exitCode}) in ${root}: ${tail(stderrText) || "no output"}. Run "npx vitest run" there to see why.`);
    return runOf(parseJsonReport(out, root), exitCode);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * Runs the project at `root` with the chaos setup injected: on a warm engine process when it can
 * (a vector and no `-t` filter), else in a fresh `vitest run`. With `vector` undefined, runs the project untouched.
 */
export async function runUnderChaos(
  testFile: string | undefined,
  testName: string | undefined,
  vector: ChaosVector | undefined,
  opts: RunOptions = {},
): Promise<ChaosRun> {
  const root = path.resolve(opts.root ?? process.cwd());
  if (!existsSync(root)) throw new Error(`Project root "${opts.root}" not found (looked in ${root}).`);
  if (vector && !testName && engineWanted()) {
    try {
      const tests = await limited(() => runInPool(root, testFile, vector, opts.timeoutMs ?? 60_000, opts.urgent), opts.urgent);
      return runOf(tests, tests.some((t) => t.status === "failed") ? 1 : 0);
    } catch (err) {
      if (!(err instanceof EngineUnavailableError)) throw err;
      engineBroken = true;
      console.error(`poltergeist: ${err.message}. Using one Vitest process per run, which is slower.`);
    }
  }
  return runInProcess(root, testFile, testName, vector, opts);
}