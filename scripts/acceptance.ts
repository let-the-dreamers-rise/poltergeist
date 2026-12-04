// Measures the acceptance numbers in DONE.md on haunted-demo: scan, possess per flake, recorded exorcisms,
// and the false-positive rate of the stable control tests under random chaos.
// Usage: npx tsx scripts/acceptance.ts [scan|possess|exorcisms|controls] [--runs N]
import path from "node:path";
import { parseArgs } from "node:util";
import { closePool, runUnderChaos } from "../src/chaos/index.js";
import { possess } from "../src/possess/possess.js";
import { DEMO_DIR, demoOptions, loadReportData } from "../src/report/data.js";
import { isExorcised } from "../src/report/stats.js";
import { writeScanJson } from "../src/scan/command.js";
import { scan, type ScanResult } from "../src/scan/scan.js";
import { randomVector } from "../src/scan/vector.js";
import { intFlag, readJsonFile } from "../src/util.js";

const ROOT = "haunted-demo";
const OUT = path.join(".poltergeist", "acceptance");
const SCAN_FILE = path.join(OUT, "scan.json");
const seconds = (start: number) => ((Date.now() - start) / 1000).toFixed(1);

async function measureScan(runs: number): Promise<void> {
  const start = Date.now();
  const result = await scan({ root: ROOT, runs, baseSeed: 1 });
  writeScanJson(result, SCAN_FILE);
  const haunted = result.tests.filter((t) => t.verdict !== "STABLE");
  console.log(`scan: ${runs} runs in ${seconds(start)} s; ${haunted.length} flagged`);
  for (const t of result.tests) console.log(`  ${t.verdict.padEnd(9)} ${t.failures}/${runs}  ${t.file} > ${t.name}`);
}

async function measurePossess(): Promise<void> {
  const flagged = readJsonFile<ScanResult>(SCAN_FILE, "Run the scan step first.").tests.filter((t) => t.verdict !== "STABLE");
  for (const t of flagged) {
    const start = Date.now();
    const { possession: p } = await possess({ target: { root: ROOT, file: t.file, name: t.name } }, path.join(OUT, "possessions"));
    console.log(`possess: ${p.reproduction.failures}/${p.reproduction.runs} in ${seconds(start)} s (${p.search.probes} probes)  ${t.name}`);
  }
}

function countExorcisms(): void {
  const data = loadReportData(demoOptions());
  const recorded = data.entries.filter((e) => e.exorcism);
  console.log(`exorcisms: ${recorded.length} recorded in ${path.relative(process.cwd(), DEMO_DIR).split(path.sep).join("/")}, ${recorded.filter(isExorcised).length} pass E-1..E-6`);
  for (const e of recorded) console.log(`  ${e.slug}: revisions ${e.exorcism!.record.revisions}, ${(e.exorcism!.record.durationMs / 1000).toFixed(0)} s`);
}

async function measureControls(runs: number): Promise<void> {
  const start = Date.now();
  const results = await Promise.all(Array.from({ length: runs }, (_, i) => runUnderChaos("tests/controls.test.ts", undefined, randomVector(2024, i), { root: ROOT })));
  const executions = results.flatMap((r) => r.tests);
  const failed = executions.filter((t) => t.status === "failed");
  const badRuns = results.filter((r) => r.tests.some((t) => t.status === "failed")).length;
  console.log(`controls: ${runs} chaos runs, ${executions.length} test executions, ${failed.length} failed, ${badRuns} runs with a failure, in ${seconds(start)} s`);
  for (const t of failed) console.log(`  failed: ${t.name}: ${t.message?.split("\n")[0]}`);
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { runs: { type: "string" } } });
const steps = positionals.length ? positionals : ["scan", "possess", "exorcisms", "controls"];
try {
  for (const step of steps) {
    if (step === "scan") await measureScan(intFlag("runs", values.runs ?? "30", 1));
    else if (step === "possess") await measurePossess();
    else if (step === "exorcisms") countExorcisms();
    else if (step === "controls") await measureControls(intFlag("runs", values.runs ?? "200", 1));
    else throw new Error(`Unknown step "${step}". Steps: scan, possess, exorcisms, controls.`);
  }
} finally {
  closePool();
}
