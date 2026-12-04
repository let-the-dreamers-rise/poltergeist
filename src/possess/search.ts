import fc from "fast-check";
import os from "node:os";
import type { ChaosVector } from "../chaos/index.js";
import { chaosVectorArbitrary } from "./arbitrary.js";
import { confirm, probe, type Confirmation, type Probe } from "./probe.js";
import type { Target } from "./types.js";

export const E1_MIN_FAILURES = 29;
const ATTEMPTS = 3;
const RUNS_PER_ATTEMPT = 30;
/** Concurrent speculative probes. One probe is a whole Vitest start-up, so overlapping them cuts the wall time. */
const SPECULATION = Math.max(2, Math.min(8, os.cpus().length >> 1));
const OPTIONAL_KEYS = ["shuffleOrder", "timerJitterMs", "clockOffsetMs", "fetchLatencyMs"] as const;

export interface SearchOptions {
  target: Target;
  fastCheckSeed?: number;
  /** Probes (test-file runs) fast-check may ask for while finding and shrinking, across all attempts. */
  maxProbes?: number;
  /** Reference time for clock offsets. */
  now?: number;
  confirmRuns?: number;
  onStep?: (step: { kind: "found" | "shrunk"; vector: ChaosVector; probes: number }) => void;
  onConfirmRun?: (done: number, total: number) => void;
}

export interface SearchResult {
  vector: ChaosVector;
  createdAt: number;
  fullName: string;
  confirmation: Confirmation;
  meetsE1: boolean;
  fastCheckSeed: number;
  probes: number;
  shrinkSteps: number;
  /** Honest account of attempts that did not work out. */
  notes: string[];
}

type Result = Probe & { fullName: string };

/** The one-edit neighbours of `v` that shrinking is most likely to try next: each perturbation dropped, each seed zeroed. */
export function shrinkNeighbours(v: ChaosVector): ChaosVector[] {
  const out: ChaosVector[] = [];
  for (const key of OPTIONAL_KEYS) {
    if (v[key] === undefined) continue;
    const { [key]: _dropped, ...rest } = v;
    out.push(rest as ChaosVector);
  }
  if (v.seed !== 0) out.push({ ...v, seed: 0 });
  if (v.randomSeed !== 0) out.push({ ...v, randomSeed: 0 });
  return out;
}

/** Caches probe results by vector, and lets callers start probes ahead of time without blocking. */
class Prober {
  private readonly cache = new Map<string, Promise<Result>>();
  private running = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly target: Target, private readonly createdAt: number) {}

  /** Result for `vector`; starts the run now if nobody has. */
  get(vector: ChaosVector): Promise<Result> {
    const key = JSON.stringify(vector);
    let p = this.cache.get(key);
    if (!p) this.cache.set(key, (p = probe(this.target, vector, this.createdAt)));
    return p;
  }

  /** Starts a run in the background, at most SPECULATION at a time. A speculative run that is never asked for is just discarded. */
  speculate(vector: ChaosVector): void {
    const key = JSON.stringify(vector);
    if (this.cache.has(key)) return;
    const run = () => {
      this.running++;
      const p = probe(this.target, vector, this.createdAt);
      p.catch(() => undefined).finally(() => { this.running--; this.queue.shift()?.(); });
      return p;
    };
    const promise = new Promise<Result>((resolve, reject) => {
      const start = () => run().then(resolve, reject);
      if (this.running < SPECULATION) start(); else this.queue.push(start);
    });
    promise.catch(() => undefined); // an error nobody asked about must not crash the process; get() still rethrows it
    this.cache.set(key, promise);
  }
}

/**
 * Searches the chaos space with fast-check for a vector that makes the target fail,
 * shrinks it, then runs it `confirmRuns` times. If it fails fewer than 29 of 30 runs
 * (canon E-1) the search restarts with the next fast-check seed, within the probe budget.
 */
export async function searchPossession(opts: SearchOptions): Promise<SearchResult> {
  const { target } = opts;
  const baseSeed = opts.fastCheckSeed ?? 1;
  const maxProbes = opts.maxProbes ?? 60;
  const createdAt = opts.now ?? Date.now();
  const confirmRuns = opts.confirmRuns ?? 30;
  const arbitrary = chaosVectorArbitrary(createdAt);
  const notes: string[] = [];
  let probes = 0;
  let fullName = target.name;
  let best: SearchResult | undefined;

  for (let attempt = 0; attempt < ATTEMPTS && probes < maxProbes; attempt++) {
    const fastCheckSeed = baseSeed + attempt;
    const prober = new Prober(target, createdAt);
    const asked = new Set<string>();
    let steps = 0;
    let lastFailing = "";
    // fast-check draws the same values for the same seed, so the values it will try first can run in parallel.
    fc.sample(arbitrary, { seed: fastCheckSeed, numRuns: SPECULATION }).forEach((v) => prober.speculate(v));

    const property = fc.asyncProperty(arbitrary, async (vector) => {
      const key = JSON.stringify(vector);
      if (!asked.has(key)) {
        if (probes >= maxProbes) return true; // budget spent: stop shrinking, keep the best failure so far
        asked.add(key);
        probes++;
      }
      const result = await prober.get(vector);
      fullName = result.fullName;
      if (result.failed && key !== lastFailing) {
        lastFailing = key;
        opts.onStep?.({ kind: steps++ === 0 ? "found" : "shrunk", vector, probes });
        shrinkNeighbours(vector).forEach((n) => prober.speculate(n));
      }
      return !result.failed;
    });
    const details = await fc.check(property, { seed: fastCheckSeed, numRuns: SPECULATION });
    if (!details.failed) {
      notes.push(`attempt ${attempt + 1} (fast-check seed ${fastCheckSeed}): no failing vector in ${probes} probes so far`);
      continue;
    }
    const vector = (details.counterexample as [ChaosVector])[0];
    const confirmation = await confirm(target, vector, createdAt, confirmRuns, undefined, opts.onConfirmRun);
    const candidate: SearchResult = {
      vector, createdAt, fullName, confirmation, fastCheckSeed, probes, shrinkSteps: Math.max(0, steps - 1),
      meetsE1: confirmation.failures >= Math.ceil((E1_MIN_FAILURES / 30) * confirmRuns), notes,
    };
    if (!best || confirmation.failures > best.confirmation.failures) best = candidate;
    if (candidate.meetsE1) break;
    notes.push(`attempt ${attempt + 1} (fast-check seed ${fastCheckSeed}): shrunk vector failed only ${confirmation.failures}/${confirmRuns} runs, below the 29/30 needed; searching again`);
  }

  if (!best) {
    throw new Error(`No failure found for "${target.name}" in ${probes} probes under chaos. The test may be stable, or raise --max-probes.`);
  }
  return { ...best, probes, notes };
}
