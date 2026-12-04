#!/usr/bin/env -S npx tsx
import { exorciseCommand, EXORCISE_USAGE, verifyCommand, VERIFY_USAGE } from "./exorcist/command.js";
import { possessCommand, POSSESS_USAGE, replayPossessionCommand, REPLAY_USAGE } from "./possess/command.js";
import { reportCommand, REPORT_USAGE } from "./report/command.js";
import { scanCommand, SCAN_USAGE } from "./scan/command.js";

type Command = (argv: string[]) => Promise<number>;

const commands: Record<string, { run: Command; usage: string }> = {
  scan: { run: scanCommand, usage: SCAN_USAGE },
  possess: { run: possessCommand, usage: POSSESS_USAGE },
  replay: { run: replayPossessionCommand, usage: REPLAY_USAGE },
  verify: { run: verifyCommand, usage: VERIFY_USAGE },
  exorcise: { run: exorciseCommand, usage: EXORCISE_USAGE },
  report: { run: reportCommand, usage: REPORT_USAGE },
};

async function main(argv: string[]): Promise<number> {
  const [name, ...rest] = argv;
  const command = name ? commands[name] : undefined;
  if (!command) {
    const list = Object.values(commands).map((c) => `  ${c.usage}`).join("\n");
    console.error(name ? `Unknown command "${name}".\n${list}` : `Usage:\n${list}`);
    return name ? 1 : 0;
  }
  return command.run(rest);
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(`poltergeist: ${err instanceof Error ? err.message : err}`); process.exitCode = 1; },
);
