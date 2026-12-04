import os from "node:os";
import { runUnderChaos, type ChaosVector, type TestOutcome } from "../chaos/index.js";
import { randomVector } from "./vector.js";

export type Cell = "pass" | "fail" | "skip";
export type Verdict = "STABLE" | "HAUNTED" | "POSSESSED";

export interface ScanOptions {
  root: string;
  runs: number;
  baseSeed: number;
  file?: string;
  testName?: string;
  concurrency?: number;
  /** Called after each finished run. */
  onRun?: (done: number, total: number) => void;
}

export interface ScanTest {
  file: string;
  name: string;
  /** One cell per run, in run order. */
  cells: Cell[];
  failures: number;
  /** failures / executed runs (skipped runs do not count). */
  failureRate: number;
  verdict: Verdict;
}

export interface ScanResult {
  root: string;
  runs: number;
  baseSeed: number;
  vectors: ChaosVector[];
  tests: ScanTest[];
}

export function verdictOf(failures: number, executed: number): Verdict {
  if (failures === 0) return "STABLE";
  return failures === executed ? "POSSESSED" : "HAUNTED";
}

const ORDER: Record<Verdict, number> = { HAUNTED: 0, POSSESSED: 1, STABLE: 2 };

function aggregate(outcomes: TestOutcome[][]): ScanTest[] {
  const byKey = new Map<string, { file: string; name: string; cells: Cell[] }>();
  outcomes.forEach((tests, run) => {
    for (const t of tests) {
      const key = `${t.file}::${t.name}`;
      let entry = byKey.get(key);
      if (!entry) byKey.set(key, (entry = { file: t.file, name: t.name, cells: Array(outcomes.length).fill("skip") }));
      entry.cells[run] = t.status === "passed" ? "pass" : t.status === "failed" ? "fail" : "skip";
    }
  });
  const tests = [...byKey.values()].filter((e) => e.cells.some((c) => c !== "skip")).map((e): ScanTest => {
    const failures = e.cells.filter((c) => c === "fail").length;
    const executed = e.cells.filter((c) => c !== "skip").length;
    return { ...e, failures, failureRate: executed ? failures / executed : 0, verdict: verdictOf(failures, executed) };
  });
  return tests.sort((a, b) =>
    ORDER[a.verdict] - ORDER[b.verdict] || b.failureRate - a.failureRate || a.file.localeCompare(b.file) || a.name.localeCompare(b.name));
}

/** Runs the suite `runs` times, each under its own chaos vector, a few vitest processes at a time. */
export async function scan(opts: ScanOptions): Promise<ScanResult> {
  const vectors = Array.from({ length: opts.runs }, (_, i) => randomVector(opts.baseSeed, i));
  const outcomes: TestOutcome[][] = Array(opts.runs).fill(undefined).map(() => []);
  const workers = Math.max(1, Math.min(opts.concurrency ?? Math.min(4, os.cpus().length), opts.runs));
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < opts.runs) {
      const i = next++;
      const run = await runUnderChaos(opts.file, opts.testName, vectors[i], { root: opts.root });
      outcomes[i] = run.tests;
      opts.onRun?.(++done, opts.runs);
    }
  }));
  const tests = aggregate(outcomes);
  if (tests.length === 0) throw new Error(`No tests found in "${opts.root}"${opts.file ? ` for file "${opts.file}"` : ""}${opts.testName ? ` matching "${opts.testName}"` : ""}.`);
  return { root: opts.root, runs: opts.runs, baseSeed: opts.baseSeed, vectors, tests };
}

