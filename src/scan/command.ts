import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { intFlag, requireDirectory, storablePath } from "../util.js";
import { colorEnabled, renderScan } from "./render.js";
import { scan, type ScanResult } from "./scan.js";

export const SCAN_USAGE = `Usage: poltergeist scan [--root haunted-demo] [--runs 30] [--file <test file>] [-t <name>] [--seed 1]`;

export function parseScanArgs(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: "string", default: "haunted-demo" },
      runs: { type: "string", default: "30" },
      file: { type: "string" },
      t: { type: "string", short: "t" },
      seed: { type: "string", default: "1" },
      out: { type: "string", default: path.join(".poltergeist", "scan.json") },
    },
  });
  requireDirectory(values.root!, "--root");
  return {
    root: storablePath(values.root!), runs: intFlag("runs", values.runs!, 1), baseSeed: intFlag("seed", values.seed!, 0),
    file: values.file, testName: values.t, out: values.out!,
  };
}

export function writeScanJson(result: ScanResult, out: string): void {
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
}

export async function scanCommand(argv: string[]): Promise<number> {
  const o = parseScanArgs(argv);
  const style = { color: colorEnabled() };
  const result = await scan({
    ...o,
    onRun: (done, total) => { if (process.stderr.isTTY) process.stderr.write(`\r  possessing� ${done}/${total}`); },
  });
  if (process.stderr.isTTY) process.stderr.write("\r\x1b[K");
  console.log(renderScan(result, style));
  writeScanJson(result, o.out);
  console.log(`\nwrote ${o.out}`);
  return 0;
}
