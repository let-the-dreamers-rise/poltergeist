#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { closePool } from "./chaos/index.js";
import { demoCommand, DEMO_USAGE } from "./demo/command.js";
import { exorciseCommand, EXORCISE_USAGE, verifyCommand, VERIFY_USAGE } from "./exorcist/command.js";
import { fenceCommand, FENCE_USAGE } from "./hooks/command.js";
import { initCommand, INIT_USAGE } from "./init/command.js";
import { possessCommand, POSSESS_USAGE, replayPossessionCommand, REPLAY_USAGE } from "./possess/command.js";
import { reportCommand, REPORT_USAGE } from "./report/command.js";
import { scanCommand, SCAN_USAGE } from "./scan/command.js";

type Command = (argv: string[]) => Promise<number>;

const commands: Record<string, { run: Command; usage: string }> = {
  demo: { run: demoCommand, usage: DEMO_USAGE },
  scan: { run: scanCommand, usage: SCAN_USAGE },
  possess: { run: possessCommand, usage: POSSESS_USAGE },
  replay: { run: replayPossessionCommand, usage: REPLAY_USAGE },
  verify: { run: verifyCommand, usage: VERIFY_USAGE },
  exorcise: { run: exorciseCommand, usage: EXORCISE_USAGE },
  report: { run: reportCommand, usage: REPORT_USAGE },
  init: { run: initCommand, usage: INIT_USAGE },
  fence: { run: fenceCommand, usage: FENCE_USAGE },
};

const HELP_FLAGS = new Set(["help", "--help", "-h"]);

function usageList(): string {
  return Object.values(commands).map((c) => `  ${c.usage}`).join("\n");
}

function version(): string {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  return pkg.version;
}

async function main(argv: string[]): Promise<number> {
  const [name, ...rest] = argv;
  if (name === "--version" || name === "-v") {
    console.log(version());
    return 0;
  }
  if (!name || HELP_FLAGS.has(name)) {
    console.log(`poltergeist ${version()}: the exorcist for flaky tests\n\nUsage:\n${usageList()}`);
    return 0;
  }
  const command = commands[name];
  if (!command) {
    console.error(`Unknown command "${name}".\n${usageList()}`);
    return 1;
  }
  if (rest.includes("--help") || rest.includes("-h")) {
    console.log(command.usage);
    return 0;
  }
  try {
    return await command.run(rest);
  } catch (err) {
    // Flag mistakes from node:util parseArgs get the command's usage line appended.
    if (err instanceof TypeError && (err as NodeJS.ErrnoException).code?.startsWith("ERR_PARSE_ARGS")) {
      throw new Error(`${err.message}\n${command.usage}`);
    }
    throw err;
  }
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(`poltergeist: ${err instanceof Error ? err.message : err}`); process.exitCode = 1; },
).finally(closePool);
