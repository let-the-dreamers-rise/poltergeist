import { mulberry32, offsetToLocalTime, type ChaosVector } from "../chaos/index.js";

/** Builds the chaos vector for scan run `index`. Same (baseSeed, index) always gives the same vector. */
export function randomVector(baseSeed: number, index: number): ChaosVector {
  const seed = (baseSeed * 1_000_003 + index * 7919 + 1) >>> 0;
  const rng = mulberry32(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  const vector: ChaosVector = { seed, randomSeed: int(1, 1_000_000) };
  if (rng() < 0.75) vector.shuffleOrder = true;
  if (rng() < 0.6) vector.timerJitterMs = int(5, 30);
  if (rng() < 0.5) {
    // Half of the clock shifts land in the last hour of the day, where time bugs live.
    const hour = rng() < 0.5 ? 23 : int(0, 23);
    vector.clockOffsetMs = offsetToLocalTime(hour, int(0, 59));
  }
  if (rng() < 0.4) {
    const min = int(0, 10);
    vector.fetchLatencyMs = [min, min + int(5, 40)];
  }
  return vector;
}
