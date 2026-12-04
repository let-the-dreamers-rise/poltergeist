import { existsSync, readFileSync } from "node:fs";
import { EXORCISM_ENV, fenceProblems, type ToolCall } from "./fence.js";

export const FENCE_USAGE = `Usage: poltergeist fence   (a Kiro PreToolUse hook: reads the tool call as JSON on stdin; exit 2 denies it)`;

const readOrUndefined = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

async function stdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

/** Denies a write that would weaken a test (canon E-4), but only while an exorcist run is active. */
export async function fenceCommand(_argv: string[], env: NodeJS.ProcessEnv = process.env, input: () => Promise<string> = stdin): Promise<number> {
  if (!env[EXORCISM_ENV]) return 0;
  let call: ToolCall;
  try {
    call = JSON.parse(await input()) as ToolCall;
  } catch {
    console.error(`poltergeist fence: stdin is not JSON, allowing the call.\n${FENCE_USAGE}`);
    return 0;
  }
  const problems = fenceProblems(call, readOrUndefined);
  if (problems.length === 0) return 0;
  console.error(`Denied by the exorcism canon (E-4: the fix must not weaken the test):\n${problems.map((p) => `- ${p}`).join("\n")}\nFix the root cause instead.`);
  return 2;
}
