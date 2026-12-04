import type { ExorcismRecord } from "../exorcist/types.js";
import type { Possession } from "../possess/types.js";
import type { ScanResult } from "../scan/scan.js";

export interface PossessionEntry {
  /** Directory name of the possession, e.g. `order-dependence--catalog-prices-a-vip-seat`. */
  slug: string;
  possession: Possession;
  /** autopsy.md as written by `poltergeist possess`. */
  autopsy: string;
  exorcism?: { record: ExorcismRecord; patch: string };
}

export interface ReportData {
  /** True when the data comes from the bundled fixtures instead of a real run. */
  demo: boolean;
  generatedAt: string;
  scan: ScanResult;
  entries: PossessionEntry[];
}
