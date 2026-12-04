export type CheckId = "E-1" | "E-2" | "E-3" | "E-4" | "E-5" | "E-6";

export interface CheckResult {
  id: CheckId;
  pass: boolean;
  evidence: string;
}

/** E-1 and E-2 also report the raw failure counts, which the exorcism record keeps. */
export interface RateCheck extends CheckResult {
  failures: number;
  runs: number;
}

export interface VerifyReport {
  /** E-1..E-6 in order. Checks that were skipped after an earlier rejection say so in their evidence. */
  checks: CheckResult[];
  before: { failures: number; runs: number };
  after: { failures: number; runs: number };
  passed: boolean;
}

export interface ExorcismRecord {
  version: 1;
  possession: string;
  branch: string;
  /** Agent calls used: 1 means the first fix was accepted. */
  revisions: number;
  checks: CheckResult[];
  before: { failures: number; runs: number };
  after: { failures: number; runs: number };
  durationMs: number;
  patch: string;
  /** ISO timestamp of the exorcism. */
  createdAt: string;
}
