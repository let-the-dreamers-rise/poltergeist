import type { ChaosVector } from "../chaos/index.js";

/** What a possession is aimed at. `file` is relative to `root`, `name` matches the end of the full test name. */
export interface Target {
  root: string;
  file: string;
  name: string;
}

export interface Frame {
  /** Path relative to the project root, forward slashes. */
  file: string;
  line: number;
  column: number;
}

export interface Failure {
  kind: "assertion" | "error";
  /** First line of the failure message. */
  message: string;
  actual?: string;
  expected?: string;
  /** Frames inside the project (node_modules and Node internals removed), innermost first. */
  frames: Frame[];
}

export interface Possession {
  version: 1;
  target: Target & { fullName: string };
  /** The shrunk chaos vector: only the perturbations needed to make the test fail. */
  vector: ChaosVector;
  /** When `vector.clockOffsetMs` was computed. Replays move the offset forward by the elapsed time. */
  createdAt: number;
  failure: Failure;
  reproduction: { failures: number; runs: number; meetsE1: boolean };
  search: { fastCheckSeed: number; probes: number; shrinkSteps: number };
  replay: string;
}
