import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { newFileDiff } from "./diff.js";

export function git(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("git", args, { cwd, maxBuffer: 64 << 20, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(`git ${args.join(" ")} failed in ${cwd}: ${stderr.trim() || err.message}`));
      else resolve(stdout);
    });
  });
}

export async function repoRoot(dir: string): Promise<string> {
  return path.resolve((await git(dir, ["rev-parse", "--show-toplevel"])).trim());
}

/** `dir` relative to the repository root, forward slashes ("" for the root). Resolves 8.3 short names and links first. */
export function projectPrefix(repo: string, dir: string): string {
  return path.relative(realpathSync.native(repo), realpathSync.native(dir)).split(path.sep).join("/");
}

/** Exact text of `file` at `ref`, or undefined when it did not exist. */
export async function showAtRef(dir: string, ref: string, file: string): Promise<string | undefined> {
  try {
    return await git(dir, ["show", `${ref}:./${file}`]);
  } catch {
    return undefined;
  }
}

/**
 * Every change under `dir` since `base`, as one unified diff with paths relative to `dir`:
 * tracked edits from `git diff` and untracked files written out as new-file diffs.
 */
export async function diffSince(dir: string, base: string): Promise<string> {
  const tracked = await git(dir, ["diff", "--relative", "--no-color", "--no-ext-diff", "--no-renames", base]);
  const untracked = (await git(dir, ["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean);
  return tracked + untracked.map((f) => newFileDiff(f, readFileSync(path.join(dir, f), "utf8"))).join("");
}

/** Changed or new files in the checkout that lie outside `projectPrefix`, relative to the repository root. */
export async function changesOutside(dir: string, projectPrefix: string): Promise<string[]> {
  const status = await git(dir, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"]);
  const inside = projectPrefix ? `${projectPrefix}/` : "";
  return status.split("\0").filter(Boolean).map((entry) => entry.slice(3)).filter((f) => !f.startsWith(inside));
}

/** A detached or branch worktree of `repo` at `ref`, in a fresh temp directory. */
export async function addWorktree(repo: string, ref: string, branch?: string): Promise<string> {
  const dest = path.join(mkdtempSync(path.join(realpathSync.native(tmpdir()), "poltergeist-wt-")), "tree");
  await git(repo, ["worktree", "add", ...(branch ? ["-b", branch] : ["--detach"]), dest, ref]);
  return dest;
}

/** Removes the worktree. The node_modules junctions go first so nothing deletes the source checkout's packages. */
export async function removeWorktree(repo: string, dest: string, projectPrefix: string, branch?: string): Promise<void> {
  for (const rel of ["", projectPrefix]) rmSync(path.join(dest, rel, "node_modules"), { recursive: true, force: true });
  // Windows can hold a just-finished Vitest worker's files for a moment, so git may fail to delete the tree. Retry the delete and prune.
  await git(repo, ["worktree", "remove", "--force", dest]).catch(() => undefined);
  rmSync(path.dirname(dest), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  await git(repo, ["worktree", "prune"]);
  if (branch) await git(repo, ["branch", "-D", branch]);
}

/** Worktrees do not contain ignored directories. Links node_modules from the source checkout so tests can run. */
export function linkNodeModules(sourceRepo: string, worktree: string, projectPrefix: string): void {
  for (const rel of ["", projectPrefix]) {
    const from = path.join(sourceRepo, rel, "node_modules");
    const to = path.join(worktree, rel, "node_modules");
    if (existsSync(from) && !existsSync(to)) symlinkSync(from, to, "junction");
  }
}

/** First of `base`, `base-2`, `base-3`... that is not yet a branch. */
export async function freeBranchName(repo: string, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    if (!(await git(repo, ["branch", "--list", name])).trim()) return name;
  }
}
