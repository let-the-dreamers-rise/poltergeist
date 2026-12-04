import { findWeakening } from "../exorcist/weaken.js";
import type { FileDiff } from "../exorcist/diff.js";

/** Set by the exorcist runner. The fence only guards sessions that carry it. */
export const EXORCISM_ENV = "POLTERGEIST_EXORCISM";

/** Test files and test runner configs: the places where a weakened check would hide a ghost. */
const GUARDED = /\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|[\\/])(?:vitest|jest)\.config\.[cm]?[jt]s$/;

export interface ToolCall {
  tool_name?: string;
  tool_input?: Record<string, unknown>;
}

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);
const lines = (s: string) => (s === "" ? [] : s.split(/\r?\n/));

/** Lines of `a` that do not appear in `b`, counting repeats. */
function without(a: string[], b: string[]): string[] {
  const pool = [...b];
  return a.filter((line) => {
    const i = pool.indexOf(line);
    if (i < 0) return true;
    pool.splice(i, 1);
    return false;
  });
}

/** What one write tool call removes from and adds to a file. Handles replace, insert/append and whole-file writes. */
export function changeOf(input: Record<string, unknown>, read: (file: string) => string | undefined): FileDiff | undefined {
  const file = text(input.path) ?? text(input.file_path);
  if (!file) return undefined;
  const oldStr = text(input.old_str) ?? text(input.oldStr);
  const newStr = text(input.new_str) ?? text(input.newStr);
  const whole = text(input.file_text) ?? text(input.text) ?? text(input.content);
  const diff = (removed: string[], added: string[]): FileDiff => ({ path: file.replace(/\\/g, "/"), status: "modified", removed, added });
  if (oldStr !== undefined) return diff(lines(oldStr), lines(newStr ?? ""));
  if (whole !== undefined) {
    const before = lines(read(file) ?? "");
    const after = lines(whole);
    return diff(without(before, after), without(after, before));
  }
  return newStr === undefined ? undefined : diff([], lines(newStr));
}

/** Reasons to deny this tool call, or an empty list when it is fine. */
export function fenceProblems(call: ToolCall, read: (file: string) => string | undefined): string[] {
  const change = call.tool_input ? changeOf(call.tool_input, read) : undefined;
  if (!change || !GUARDED.test(change.path)) return [];
  return findWeakening([change]);
}
