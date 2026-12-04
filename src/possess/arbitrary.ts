import fc from "fast-check";
import { offsetToLocalTime, type ChaosVector } from "../chaos/index.js";

/**
 * Arbitrary over ChaosVector. `seed` and `randomSeed` are always present: they make every
 * other source of randomness reproducible, so a found failure can be replayed.
 * The perturbations (shuffle, jitter, clock, fetch latency) are optional, so fast-check
 * shrinks by deleting them.
 *
 * Numbers shrink only to zero (or, for a perturbation, to absent). The goal is the minimal
 * set of active perturbations, and walking a seed down through nearby values would cost one
 * Vitest run per step.
 *
 * `now` is the reference for clock offsets. The hour leans towards 23 because the last
 * hour of the day is where date bugs live.
 */
export function chaosVectorArbitrary(now: number): fc.Arbitrary<ChaosVector> {
  const hour = fc.oneof({ weight: 2, arbitrary: fc.constant(23) }, { weight: 1, arbitrary: fc.noShrink(fc.integer({ min: 0, max: 23 })) });
  const zeroable = (max: number) => fc.option(fc.noShrink(fc.integer({ min: 1, max })), { nil: 0, freq: 2 });
  return fc.record(
    {
      seed: zeroable(99_999),
      randomSeed: zeroable(99_999),
      shuffleOrder: fc.constant(true),
      timerJitterMs: fc.noShrink(fc.integer({ min: 1, max: 30 })),
      clockOffsetMs: fc.tuple(hour, zeroable(59)).map(([h, m]) => offsetToLocalTime(h, m, now)),
      fetchLatencyMs: fc.noShrink(fc.tuple(fc.nat(10), fc.integer({ min: 1, max: 40 }))).map(([min, span]): [number, number] => [min, min + span]),
    },
    { requiredKeys: ["seed", "randomSeed"] },
  );
}

const PERTURBATIONS = ["shuffleOrder", "timerJitterMs", "clockOffsetMs", "fetchLatencyMs"] as const;

/** Names of the optional perturbations switched on in `vector`. */
export function activePerturbations(vector: ChaosVector): string[] {
  return PERTURBATIONS.filter((k) => vector[k] !== undefined);
}

