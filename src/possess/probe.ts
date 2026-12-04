import path from "node:path";
import { rerunOnHarnessError, runUnderChaos, type ChaosVector, type TestOutcome } from "../chaos/index.js";
import type { Target } from "./types.js";

export interface Probe {
  failed: boolean;
  message?: string;
}

export interface Confirmation {
  failures: number;
  runs: number;
  /** One cell per run: true when the test failed. */
  cells: boolean[];
  /** Failure message of the first failing run. */
  message?: string;
}

/** Makes `vector.clockOffsetMs` (computed at `createdAt`) land on the same wall-clock time now. */
export function anchorClock(vector: ChaosVector, createdAt: number, now = Date.now()): ChaosVector {
  if (vector.clockOffsetMs === undefined) return vector;
  return { ...vector, clockOffsetMs: vector.clockOffsetMs - (now - createdAt) };
}

/**
 * The test file as a forward-slash path relative to the project root. Accepts a path relative to
 * the project root, relative to the current folder (`<root>/tests/x.ts`), or absolute.
 */
export function normalizeFile(file: string, root: string): string {
  const slashes = (s: string) => s.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
  const f = path.isAbsolute(file) ? slashes(path.relative(path.resolve(root), file)) : slashes(file);
  const r = slashes(root);
  return f.startsWith(`${r}/`) ? f.slice(r.length + 1) : f;
}

/** Finds the one test matching `target` in a run. Fails loudly on zero or several matches. */
export function findOutcome(tests: TestOutcome[], target: Target): TestOutcome {
  const inFile = tests.filter((t) => t.file === target.file);
  if (inFile.length === 0) throw new Error(`No tests ran in "${target.file}" (root "${target.root}"). Check --file.`);
  const exact = inFile.filter((t) => t.name === target.name);
  const hits = exact.length ? exact : inFile.filter((t) => t.name.endsWith(target.name) || t.name.includes(target.name));
  if (hits.length === 0) {
    throw new Error(`No test named "${target.name}" in ${target.file}. Found: ${inFile.map((t) => `"${t.name}"`).join(", ")}`);
  }
  if (hits.length > 1) {
    throw new Error(`"${target.name}" matches ${hits.length} tests in ${target.file}; use a longer name. Matches: ${hits.map((t) => `"${t.name}"`).join(", ")}`);
  }
  return hits[0]!;
}

/**
 * Runs the whole test file under `vector` and reports the target test only.
 * The file runs in full (no -t filter) so order-dependent tests see their neighbours.
 */
export async function probe(target: Target, vector: ChaosVector, createdAt: number, urgent = false): Promise<Probe & { fullName: string }> {
  const run = await rerunOnHarnessError(() => runUnderChaos(target.file, undefined, anchorClock(vector, createdAt), { root: target.root, pool: "threads", urgent }));
  const outcome = findOutcome(run.tests, target);
  return { failed: outcome.status === "failed", message: outcome.message, fullName: outcome.name };
}

/** Runs `runs` probes, a few at a time, and counts how many fail. */
export async function confirm(
  target: Target, vector: ChaosVector, createdAt: number, runs = 30, concurrency = 10,
  onRun?: (done: number, total: number) => void,
): Promise<Confirmation> {
  const cells: boolean[] = Array(runs).fill(false);
  const messages: Array<string | undefined> = Array(runs).fill(undefined);
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, runs) }, async () => {
    while (next < runs) {
      const i = next++;
      const p = await probe(target, vector, createdAt);
      cells[i] = p.failed;
      messages[i] = p.message;
      onRun?.(++done, runs);
    }
  }));
  const first = cells.findIndex(Boolean);
  return { failures: cells.filter(Boolean).length, runs, cells, message: first >= 0 ? messages[first] : undefined };
}
