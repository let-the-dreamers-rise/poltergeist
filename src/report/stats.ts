import type { ScanTest } from "../scan/scan.js";
import type { PossessionEntry, ReportData } from "./types.js";

export interface Rate {
  failures: number;
  runs: number;
}

export const pct = (r: Rate): string => `${r.runs ? ((r.failures / r.runs) * 100).toFixed(1) : "0.0"}%`;
export const fraction = (r: Rate): string => `${r.failures}/${r.runs}`;

/** The scan row that belongs to a possession. */
export function scanTestFor(data: ReportData, entry: PossessionEntry): ScanTest | undefined {
  const { file, fullName } = entry.possession.target;
  return data.scan.tests.find((t) => t.file === file && fullName.endsWith(t.name));
}

/** E-3 reports "500 chaos vectors: 0 failed (...)". Returns undefined when the evidence has another shape. */
export function chaosRate(entry: PossessionEntry): Rate | undefined {
  const evidence = entry.exorcism?.record.checks.find((c) => c.id === "E-3")?.evidence;
  const m = evidence ? /^(\d+) chaos vectors: (\d+) failed/.exec(evidence) : null;
  return m ? { runs: Number(m[1]), failures: Number(m[2]) } : undefined;
}

export const isExorcised = (e: PossessionEntry): boolean => e.exorcism?.record.checks.every((c) => c.pass) ?? false;

export interface Headline {
  /** The case the hero is about: the rarest ghost that has been exorcised, else the rarest possessed test. */
  entry?: PossessionEntry;
  /** The test name when nothing has been possessed yet. */
  fallbackName: string;
  scanRate: Rate;
  seedRate?: Rate;
  chaos?: Rate;
}

export interface ReportStats {
  runs: number;
  haunted: number;
  possessed: number;
  exorcised: number;
  weakened: number;
  stable: number;
  headline: Headline;
}

export function computeStats(data: ReportData): ReportStats {
  const haunted = data.scan.tests.filter((t) => t.verdict !== "STABLE");
  const exorcised = data.entries.filter(isExorcised);
  const rarity = (e: PossessionEntry) => scanTestFor(data, e)?.failureRate ?? 1;
  const pool = exorcised.length ? exorcised : data.entries;
  const entry = [...pool].sort((a, b) => rarity(a) - rarity(b))[0];
  const scanned = entry ? scanTestFor(data, entry) : haunted[0];
  const rec = entry?.exorcism?.record;
  return {
    runs: data.scan.runs,
    haunted: haunted.length,
    possessed: data.entries.length,
    exorcised: exorcised.length,
    weakened: data.entries.filter((e) => e.exorcism?.record.checks.some((c) => c.id === "E-4" && !c.pass)).length,
    stable: data.scan.tests.length - haunted.length,
    headline: {
      entry,
      fallbackName: scanned?.name ?? data.scan.tests[0]?.name ?? "no tests",
      scanRate: { failures: scanned?.failures ?? 0, runs: data.scan.runs },
      seedRate: entry && { failures: entry.possession.reproduction.failures, runs: entry.possession.reproduction.runs },
      chaos: entry ? chaosRate(entry) : undefined,
    },
  };
}

