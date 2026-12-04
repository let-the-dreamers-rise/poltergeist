import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { EXORCISM_ENV } from "../hooks/fence.js";
import type { Possession } from "../possess/types.js";
import type { CheckResult } from "./types.js";

export const AGENT = "exorcist";
export const TRUSTED_TOOLS = "fs_read,fs_write,execute_bash";

/** KIRO_CLI, then `kiro-cli` on PATH, then the Windows install location. */
export function findKiroCli(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (file: string) => boolean = existsSync,
): string {
  if (env.KIRO_CLI) {
    if (!exists(env.KIRO_CLI)) throw new Error(`KIRO_CLI points at ${env.KIRO_CLI}, which does not exist.`);
    return env.KIRO_CLI;
  }
  const names = platform === "win32" ? ["kiro-cli.exe", "kiro-cli.cmd"] : ["kiro-cli"];
  const sep = platform === "win32" ? ";" : ":";
  const join = platform === "win32" ? path.win32.join : path.posix.join;
  for (const dir of (env.PATH ?? env.Path ?? "").split(sep).filter(Boolean)) {
    for (const name of names) if (exists(join(dir, name))) return join(dir, name);
  }
  if (platform === "win32" && env.LOCALAPPDATA) {
    const fallback = path.win32.join(env.LOCALAPPDATA, "Kiro-Cli", "kiro-cli.exe");
    if (exists(fallback)) return fallback;
  }
  throw new Error("kiro-cli not found. Install Kiro CLI, put it on PATH, or set KIRO_CLI to its full path. (Use --dry-run to replay a stored exorcism without it.)");
}

export function kiroArgs(prompt: string): string[] {
  return ["chat", "--no-interactive", "--agent", AGENT, `--trust-tools=${TRUSTED_TOOLS}`, prompt];
}

export interface PromptInput {
  possession: Possession;
  possessionJson: string;
  autopsy: string;
  /** Absolute path of the project directory in the worktree. */
  projectDir: string;
  /** Shell command that runs the verifier on the worktree; slow, so the agent may run it once it thinks it is done. */
  verifyCommand: string;
  /** Failing checks from the previous attempt, if any. */
  rejected?: CheckResult[];
}

/** The agent's whole brief: the canon in one paragraph, the evidence, and (on a revision) why the last fix was rejected. */
export function buildPrompt(input: PromptInput): string {
  const { possession: p } = input;
  const parts = [
    `You are the exorcist. Fix the flaky test "${p.target.fullName}" in ${p.target.file}. The project is ${input.projectDir}; work only there and do not commit.`,
    `Canon (checked by deterministic code, not by you): the possession seed must pass 30 of 30 runs, 500 random chaos seeds and the full suite must pass, no assertion may be removed or loosened, no skip, retry or longer timeout may be added, you may only touch the files named in the autopsy (and what they import), and you must add a regression test named <test>.possessed.test.ts next to the flaky test that pins the possession seed and runs in under 2 seconds.`,
    `Write files as UTF-8 without a byte order mark and keep each file's existing line endings. Fix the root cause. Do not mask it. When you think you are done, you may run the verifier (it takes a few minutes): ${input.verifyCommand}`,
    `possession.json:\n\`\`\`json\n${input.possessionJson.trim()}\n\`\`\``,
    `autopsy.md:\n\`\`\`markdown\n${input.autopsy.trim()}\n\`\`\``,
  ];
  if (input.rejected?.length) {
    parts.push(
      `Your previous fix is still in the working tree and was rejected:\n${input.rejected.map((c) => `- ${c.id}: ${c.evidence}`).join("\n")}\nRevise it so every one of these passes.`,
    );
  }
  return parts.join("\n\n");
}

export interface AgentRun {
  exitCode: number | null;
  output: string;
}

/** Runs `kiro-cli chat --no-interactive --agent exorcist` in `cwd`. Rejects only when the binary cannot start. */
export function runAgent(binary: string, prompt: string, cwd: string, timeoutMs: number): Promise<AgentRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, kiroArgs(prompt), { cwd, env: { ...process.env, [EXORCISM_ENV]: "1" }, windowsHide: true, timeout: timeoutMs, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (d) => { output += d; });
    child.stderr.on("data", (d) => { output += d; });
    child.on("error", (err) => reject(new Error(`could not start ${binary}: ${err.message}`)));
    child.on("close", (exitCode) => resolve({ exitCode, output }));
  });
}
