import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { limited } from "./limiter.js";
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
}

const here = path.dirname(fileURLToPath(import.meta.url));
const chaosConfig = path.join(here, "vitest.chaos.config.ts");

function findUp(start: string, rel: string): string | undefined {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const p = path.join(dir, rel);
    if (existsSync(p)) return p;
    if (path.dirname(dir) === dir) return undefined;
  }
}

function findBaseConfig(root: string): string | undefined {
  for (const n of ["vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs",
                   "vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs"]) {
    const p = path.join(root, n);
    if (existsSync(p)) return p;
  }
  return undefined;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Runs `vitest run` on the project at `root` with the chaos setup injected.
 * With `vector` undefined, runs the project untouched.
 */
export async function runUnderChaos(
  testFile: string | undefined,
  testName: string | undefined,
  vector: ChaosVector | undefined,
  opts: RunOptions = {},
): Promise<ChaosRun> {
  const root = path.resolve(opts.root ?? process.cwd());
  const bin = findUp(root, path.join("node_modules", "vitest", "vitest.mjs"))
    ?? findUp(here, path.join("node_modules", "vitest", "vitest.mjs"));
  if (!bin) throw new Error("vitest not found");

  const tmp = mkdtempSync(path.join(tmpdir(), "poltergeist-"));
  const out = path.join(tmp, "result.json");
  const args = [bin, "run", "--root", root, "--reporter=json", `--outputFile=${out}`];
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env[CHAOS_ENV];
  delete env[BASE_CONFIG_ENV];
  if (vector) {
    args.push("--config", chaosConfig);
    env[CHAOS_ENV] = JSON.stringify(vector);
    const base = findBaseConfig(root);
    if (base) env[BASE_CONFIG_ENV] = base;
  }
  if (opts.pool) args.push(`--pool=${opts.pool}`);
  if (testFile) args.push(testFile);
  if (testName) args.push("-t", escapeRe(testName));

  try {
    const exitCode = await limited(() => new Promise<number | null>((resolve, reject) => {
      const child = execFile(process.execPath, args, { cwd: root, env, timeout: opts.timeoutMs ?? 60_000, maxBuffer: 64 << 20 },
        (err, _stdout, stderr) => {
          if (err && (err as any).killed) return reject(new Error(`vitest timed out\n${stderr}`));
          resolve(child.exitCode);
        });
    }));
    if (!existsSync(out)) throw new Error(`vitest produced no JSON report (exit ${exitCode})`);
    const json = JSON.parse(readFileSync(out, "utf8"));
    const tests: TestOutcome[] = [];
    for (const f of json.testResults ?? []) {
      const file = path.relative(root, f.name).split(path.sep).join("/");
      for (const a of f.assertionResults ?? []) {
        tests.push({
          file,
          name: a.fullName ?? [...(a.ancestorTitles ?? []), a.title].join(" "),
          status: a.status === "passed" ? "passed" : a.status === "failed" ? "failed" : "skipped",
          message: a.failureMessages?.[0],
          durationMs: a.duration ?? undefined,
        });
      }
    }
    return { tests, allPassed: tests.length > 0 && tests.every((t) => t.status !== "failed"), exitCode };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
