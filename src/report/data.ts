import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExorcismRecord } from "../exorcist/types.js";
import type { Possession } from "../possess/types.js";
import type { ScanResult } from "../scan/scan.js";
import type { PossessionEntry, ReportData } from "./types.js";

/** The bundled fixtures, found relative to this file so `poltergeist report --demo` works from any directory. */
export const DEMO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "report", "demo-data");

function readJson<T>(file: string): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err instanceof Error ? err.message : err}`);
  }
}

function readEntry(dir: string): PossessionEntry | undefined {
  const possessionFile = path.join(dir, "possession.json");
  if (!existsSync(possessionFile)) return undefined;
  const autopsyFile = path.join(dir, "autopsy.md");
  const entry: PossessionEntry = {
    slug: path.basename(dir),
    possession: readJson<Possession>(possessionFile),
    autopsy: existsSync(autopsyFile) ? readFileSync(autopsyFile, "utf8") : "",
  };
  const recordFile = path.join(dir, "exorcism.json");
  if (existsSync(recordFile)) {
    const record = readJson<ExorcismRecord>(recordFile);
    const patchFile = path.join(dir, record.patch);
    if (!existsSync(patchFile)) throw new Error(`${patchFile} not found, but ${recordFile} refers to it.`);
    entry.exorcism = { record, patch: readFileSync(patchFile, "utf8") };
  }
  return entry;
}

export interface LoadOptions {
  scanPath: string;
  possessionsDir: string;
  demo?: boolean;
}

/** Position of a possession's test in the scan, so cases come out in the scan's order (most haunted first). */
function scanRank(scan: ScanResult, entry: PossessionEntry): number {
  const { file, fullName } = entry.possession.target;
  const i = scan.tests.findIndex((t) => t.file === file && fullName.endsWith(t.name));
  return i < 0 ? scan.tests.length : i;
}

/** Reads the scan and every possession (with its exorcism, when there is one). */
export function loadReportData(opts: LoadOptions): ReportData {
  if (!existsSync(opts.scanPath)) {
    throw new Error(`${opts.scanPath} not found. Run "poltergeist scan" first, or build the example report with "poltergeist report --demo".`);
  }
  const scan = readJson<ScanResult>(opts.scanPath);
  const dirs = existsSync(opts.possessionsDir)
    ? readdirSync(opts.possessionsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(opts.possessionsDir, d.name))
    : [];
  const entries = dirs.map(readEntry).filter((e): e is PossessionEntry => e !== undefined);
  entries.sort((a, b) => scanRank(scan, a) - scanRank(scan, b) || a.slug.localeCompare(b.slug));
  return { demo: opts.demo ?? false, generatedAt: new Date().toISOString(), scan, entries };
}

export const demoOptions = (): LoadOptions => ({
  scanPath: path.join(DEMO_DIR, "scan.json"),
  possessionsDir: path.join(DEMO_DIR, "possessions"),
  demo: true,
});



