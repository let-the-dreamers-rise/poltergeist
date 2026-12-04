/**
 * One point in the chaos space. Every field except `seed` is optional: an absent
 * field means "that perturbation is off", so a vector can be shrunk to the
 * minimal set of active perturbations.
 */
export interface ChaosVector {
  /** Master seed. Drives the test-order shuffle, timer jitter and fetch latency. */
  seed: number;
  /** Seeds Math.random. Absent: Math.random is left alone. */
  randomSeed?: number;
  /** Shifts Date.now() and `new Date()` by this many ms (time-of-day, month-end, DST). */
  clockOffsetMs?: number;
  /** Shuffles test and file order using `seed`. */
  shuffleOrder?: boolean;
  /** Adds seeded 0..N ms of extra delay to setTimeout, setInterval and setImmediate. */
  timerJitterMs?: number;
  /** Adds seeded [min, max] ms of latency before every globalThis.fetch call. */
  fetchLatencyMs?: [number, number];
}

export const CHAOS_ENV = "POLTERGEIST_CHAOS";
export const BASE_CONFIG_ENV = "POLTERGEIST_BASE_CONFIG";

export function parseVector(raw: string | undefined): ChaosVector | undefined {
  if (!raw) return undefined;
  let v: ChaosVector;
  try {
    v = JSON.parse(raw) as ChaosVector;
  } catch {
    throw new Error(`${CHAOS_ENV} is not valid JSON: ${raw.slice(0, 80)}`);
  }
  if (typeof v !== "object" || v === null || typeof v.seed !== "number") {
    throw new Error(`${CHAOS_ENV} must be a JSON object with a numeric "seed"`);
  }
  return v;
}
