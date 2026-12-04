import type { ChaosVector } from "../chaos/index.js";

const hours = (ms: number) => `${ms >= 0 ? "+" : "-"}${Math.abs(ms / 3_600_000).toFixed(1)} h`;

/** A chaos vector as key/value pairs, only for the perturbations that are switched on. */
export function vectorPairs(v: ChaosVector): Array<[string, string]> {
  const pairs: Array<[string, string]> = [["seed", String(v.seed)]];
  if (v.randomSeed !== undefined) pairs.push(["randomSeed", String(v.randomSeed)]);
  if (v.shuffleOrder) pairs.push(["shuffleOrder", "true"]);
  if (v.clockOffsetMs !== undefined) pairs.push(["clockOffset", hours(v.clockOffsetMs)]);
  if (v.timerJitterMs !== undefined) pairs.push(["timerJitter", `0 to ${v.timerJitterMs} ms`]);
  if (v.fetchLatencyMs) pairs.push(["fetchLatency", `${v.fetchLatencyMs[0]} to ${v.fetchLatencyMs[1]} ms`]);
  return pairs;
}

/** The tooltip for one scan cell: the run number, its verdict and what chaos it ran under. */
export function cellTip(run: number, v: ChaosVector | undefined): string {
  return [`run ${run + 1}`, ...(v ? vectorPairs(v).map(([k, val]) => `${k} ${val}`) : [])].join("|");
}
