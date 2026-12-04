// Records four real CLI runs on haunted-demo, colours kept, as the terminal frames of the video.
// One story: scan finds the order-dependence ghost, possess traps it, exorcise replays the recorded fix, verify proves it.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addWorktree, git, linkNodeModules, projectPrefix, removeWorktree, repoRoot } from "../../src/exorcist/git.js";
import { slugify } from "../../src/possess/possess.js";

const TEST_FILE = "tests/order-dependence.test.ts";
const TEST_NAME = "prices a vip seat";
const FULL_NAME = "catalog > prices a vip seat";
const RECORDED = path.join("report", "demo-data", "possessions", slugify(TEST_FILE, FULL_NAME));
const STATE = path.join(".poltergeist", "record");
const POSSESSIONS = ".poltergeist/record/possessions";
const SCAN_FILE = path.join(".poltergeist", "scan.json");

export const promptLine = (command: string): string => `\x1b[38;5;244m$\x1b[0m ${command}`;
export const normalizeNewlines = (s: string): string => s.replace(/\r\n/g, "\n");
export const hasAnsi = (s: string): boolean => s.includes("\x1b[");

/** `npx poltergeist <args>`, quoting arguments that contain spaces. */
export const commandLine = (args: string[]): string =>
  ["npx", "poltergeist", ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))].join(" ");

/** A path under the temp dir as `/tmp/<rest>` with forward slashes; any other path is returned unchanged. */
export function displayPath(p: string, tmp: string): string {
  const rel = path.relative(tmp, p);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return p;
  return `/tmp/${rel.split(path.sep).join("/")}`;
}

/** The file text: prompt line, blank line, then the output verbatim with LF line endings. */
export const transcript = (command: string, output: string): string => `${promptLine(command)}\n\n${normalizeNewlines(output)}`;

/** Why a capture is unusable, or undefined when it is fine. */
export function captureError(command: string, code: number | null, output: string): string | undefined {
  const problem = code !== 0 ? `exited with code ${code}` : !hasAnsi(output) ? "printed no ANSI colour escapes" : undefined;
  if (!problem) return undefined;
  const tail = normalizeNewlines(output).trimEnd().split("\n").slice(-20).join("\n");
  return `${command} ${problem}. Last lines of output:\n${tail}`;
}

/** The tsx CLI script: dist/cli.mjs, or whatever tsx's package.json names as its bin. */
function tsxEntry(repo: string): string {
  const dir = path.join(repo, "node_modules", "tsx");
  const usual = path.join(dir, "dist", "cli.mjs");
  if (existsSync(usual)) return usual;
  const { bin } = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as { bin: string | Record<string, string> };
  return path.join(dir, typeof bin === "string" ? bin : bin.tsx!);
}

/** Runs the CLI with colours forced; stdout and stderr interleaved in arrival order. */
function runCli(repo: string, tsx: string, args: string[]): Promise<{ code: number | null; output: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: "1" };
  delete env.NO_COLOR;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [tsx, "src/cli.ts", ...args], { cwd: repo, env, windowsHide: true });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stderr.on("data", (c: Buffer) => chunks.push(c));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output: Buffer.concat(chunks).toString("utf8") }));
  });
}

export async function recordTerminal(outDir: string, log: (line: string) => void = console.log): Promise<string[]> {
  const repo = await repoRoot(path.dirname(fileURLToPath(import.meta.url)));
  const tsx = tsxEntry(repo);
  const scanFile = path.join(repo, SCAN_FILE);
  const scanBackup = existsSync(scanFile) ? readFileSync(scanFile) : undefined;
  const state = path.join(repo, STATE);
  const written: string[] = [];
  mkdirSync(outDir, { recursive: true });
  rmSync(state, { recursive: true, force: true });

  const record = async (name: string, args: string[], shown = args): Promise<void> => {
    const command = commandLine(shown);
    log(`recording ${command}`);
    const started = Date.now();
    const { code, output } = await runCli(repo, tsx, args);
    const error = captureError(command, code, output);
    if (error) throw new Error(error);
    const file = path.join(outDir, `terminal-${name}.txt`);
    writeFileSync(file, transcript(command, output));
    written.push(file);
    log(`wrote ${file} (exit ${code}, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
  };

  try {
    await record("scan", ["scan", "--root", "haunted-demo", "--runs", "30"]);
    await record("possess", ["possess", "--root", "haunted-demo", "--file", TEST_FILE, "-t", TEST_NAME, "--out", POSSESSIONS]);

    const dir = `${POSSESSIONS}/${slugify(TEST_FILE, FULL_NAME)}`;
    for (const f of ["exorcism.json", "exorcism.patch"]) cpSync(path.join(repo, RECORDED, f), path.join(repo, dir, f));
    await record("exorcise-replay", ["exorcise", dir, "--dry-run"]);

    const tree = await addWorktree(repo, "HEAD");
    const prefix = projectPrefix(repo, path.join(repo, "haunted-demo"));
    try {
      linkNodeModules(repo, tree, prefix);
      // With core.autocrlf the checked-out patch has CRLF lines, which git apply rejects; the committed blob is LF.
      // The copy sits next to the worktree, so removeWorktree deletes it.
      const patch = path.join(path.dirname(tree), "exorcism.patch");
      writeFileSync(patch, normalizeNewlines(readFileSync(path.join(repo, RECORDED, "exorcism.patch"), "utf8")));
      await git(tree, ["apply", patch]);
      const workdir = path.join(tree, "haunted-demo");
      const args = (w: string) => ["verify", dir, "--workdir", w, "--base", "HEAD"];
      await record("verify", args(workdir), args(displayPath(workdir, realpathSync.native(tmpdir()))));
    } finally {
      await removeWorktree(repo, tree, prefix);
    }
  } finally {
    if (scanBackup) writeFileSync(scanFile, scanBackup);
    else rmSync(scanFile, { force: true });
    rmSync(state, { recursive: true, force: true });
  }
  return written;
}
