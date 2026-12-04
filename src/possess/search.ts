import fc from "fast-check";
import type { ChaosVector } from "../chaos/index.js";
import { POOL_SIZE } from "../chaos/pool.js";
import { chaosVectorArbitrary } from "./arbitrary.js";
import { confirm, probe, type Confirmation, type Probe } from "./probe.js";
import type { Target } from "./types.js";

/** Canon E-1: the seed must fail at least 29 of 30 runs. */
export const E1_MIN_FAILURES = 29;
export const E1_RUNS = 30;

/** Failures needed out of `runs` to meet E-1, scaled from 29 of 30. */
export const minFailuresForE1 = (runs: number): number => Math.ceil((E1_MIN_FAILURES / E1_RUNS) * runs);
const ATTEMPTS = 3;
/**
 * Concurrent speculative probes: as many as there are engine processes. More would queue in front of
 * the probe fast-check asks for next and delay it.
 */
const SPECULATION = Math.max(2, POOL_SIZE);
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
  /** Speculative runs not started yet, by vector key. `get` starts one at once when it is asked for. */
  private readonly waiting = new Map<string, (urgent: boolean) => void>();
  private running = 0;

  constructor(private readonly target: Target, private readonly createdAt: number) {}

  /** Result for `vector`; starts the run now, ahead of speculative ones, if it has not started. */
  get(vector: ChaosVector): Promise<Result> {
    const key = JSON.stringify(vector);
    const queued = this.waiting.get(key);
    if (queued) {
      this.waiting.delete(key);
      queued(true);
    }
    let p = this.cache.get(key);
    if (!p) this.cache.set(key, (p = probe(this.target, vector, this.createdAt, true)));
    return p;
  }

  /** Starts a run in the background, at most SPECULATION at a time. A speculative run that is never asked for is just discarded. */
  speculate(vector: ChaosVector): void {
    const key = JSON.stringify(vector);
    if (this.cache.has(key)) return;
    const promise = new Promise<Result>((resolve, reject) => {
      const start = (urgent: boolean) => {
        this.running++;
        probe(this.target, vector, this.createdAt, urgent).then(resolve, reject).finally(() => {
          this.running--;
          this.startNext();
        });
      };
      if (this.running < SPECULATION) start(false); else this.waiting.set(key, start);
    });
    promise.catch(() => undefined); // an error nobody asked about must not crash the process; get() still rethrows it
    this.cache.set(key, promise);
  }

  private startNext(): void {
    const next = this.waiting.entries().next();
    if (next.done) return;
    this.waiting.delete(next.value[0]);
    next.value[1](false);
  }
}
interface SearchState {
  /** Probes started so far, across all attempts. */
  probes: number;
  /** Full test name as Vitest reports it, learned from the first probe. */
  fullName: string;
}

/** One fast-check pass with one seed. Returns the shrunk failing vector, or undefined when nothing failed. */
async function findVector(
  opts: SearchOptions, arbitrary: fc.Arbitrary<ChaosVector>, state: SearchState, createdAt: number, fastCheckSeed: number,
): Promise<{ vector?: ChaosVector; steps: number }> {
  const maxProbes = opts.maxProbes ?? 60;
  const prober = new Prober(opts.target, createdAt);
  const asked = new Set<string>();
  let steps = 0;
  let lastFailing = "";
  // fast-check draws the same values for the same seed, so the values it will try first can run in parallel.
  fc.sample(arbitrary, { seed: fastCheckSeed, numRuns: SPECULATION }).forEach((v) => prober.speculate(v));

  const property = fc.asyncProperty(arbitrary, async (vector) => {
    const key = JSON.stringify(vector);
    if (!asked.has(key)) {
      if (state.probes >= maxProbes) return true; // budget spent: stop shrinking, keep the best failure so far
      asked.add(key);
      state.probes++;
    }
    const result = await prober.get(vector);
    state.fullName = result.fullName;
    if (result.failed && key !== lastFailing) {
      lastFailing = key;
      opts.onStep?.({ kind: steps++ === 0 ? "found" : "shrunk", vector, probes: state.probes });
      shrinkNeighbours(vector).forEach((n) => prober.speculate(n));
    }
    return !result.failed;
  });
  const details = await fc.check(property, { seed: fastCheckSeed, numRuns: SPECULATION });
  return { vector: details.failed ? (details.counterexample as [ChaosVector])[0] : undefined, steps };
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
  const confirmRuns = opts.confirmRuns ?? E1_RUNS;
  const arbitrary = chaosVectorArbitrary(createdAt);
  const notes: string[] = [];
  const state: SearchState = { probes: 0, fullName: target.name };
  let best: SearchResult | undefined;

  for (let attempt = 0; attempt < ATTEMPTS && state.probes < maxProbes; attempt++) {
    const fastCheckSeed = baseSeed + attempt;
    const label = `attempt ${attempt + 1} (fast-check seed ${fastCheckSeed})`;
    const { vector, steps } = await findVector(opts, arbitrary, state, createdAt, fastCheckSeed);
    if (!vector) {
      notes.push(`${label}: no failing vector in ${state.probes} probes so far`);
      continue;
    }
    const confirmation = await confirm(target, vector, createdAt, confirmRuns, undefined, opts.onConfirmRun);
    const candidate: SearchResult = {
      vector, createdAt, fullName: state.fullName, confirmation, fastCheckSeed, probes: state.probes, shrinkSteps: Math.max(0, steps - 1),
      meetsE1: confirmation.failures >= minFailuresForE1(confirmRuns), notes,
    };
    if (!best || confirmation.failures > best.confirmation.failures) best = candidate;
    if (candidate.meetsE1) break;
    notes.push(`${label}: shrunk vector failed only ${confirmation.failures}/${confirmRuns} runs, below the 29/30 needed; searching again`);
  }

  if (!best) {
    throw new Error(`No failure found for "${target.name}" in ${state.probes} probes under chaos. The test may be stable, or raise --max-probes.`);
  }
  return { ...best, probes: state.probes, notes };
}