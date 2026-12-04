import type { FileDiff } from "./diff.js";

const norm = (line: string) => line.trim().replace(/\s+/g, " ");

/** The matcher chain of an `expect(...)` line, e.g. `.toBe(20)`, so a changed subject does not count as loosening. */
export function expectTail(line: string): string | undefined {
  const start = line.indexOf("expect(");
  if (start < 0) return undefined;
  let depth = 0;
  for (let i = start + "expect".length; i < line.length; i++) {
    if (line[i] === "(") depth++;
    else if (line[i] === ")" && --depth === 0) return norm(line.slice(i + 1)).replace(/;\s*(\/\/.*)?$/, "");
  }
  return norm(line.slice(start));
}

const testTitle = (line: string) => /^\s*(?:it|test)(?:\.\w+)*\(\s*(["'`])(.+?)\1/.exec(line)?.[2];

const SKIP = /\.(?:skip|only|todo|skipIf)\b|\b(?:xit|xtest|xdescribe|fit|fdescribe)\(/;
/** Vitest `retry` / `repeats` options and Jest `retryTimes(...)`, as code: a key, an assignment or a call. */
const RETRY = /\b(?:retry|retries|retryTimes|repeats)\s*[:=(]/i;
const TIMEOUT_KEY = /\b(?:test|hook|teardown)?timeout\s*[:=(]\s*([\d_]+)/i;
const TIMEOUT_ARG = /^\s*\}?\)?\s*,\s*([\d_]+)\s*\)\s*;?\s*$/;

const timeoutOf = (line: string): number | undefined => {
  const raw = TIMEOUT_KEY.exec(line)?.[1] ?? TIMEOUT_ARG.exec(line)?.[1];
  return raw === undefined ? undefined : Number(raw.replace(/_/g, ""));
};

/** The code on a line, without comments, so prose such as "no id repeats" is not read as a retry. */
function codeOf(line: string): string {
  if (/^\s*(?:\/\/|\/\*|\*)/.test(line)) return "";
  return line.replace(/(^|\s)\/\/.*$/, "$1").replace(/\/\*.*?\*\//g, "");
}

/** Removes one entry equal to `value` from `pool`. Returns whether it was there. */
function take(pool: string[], matches: (candidate: string) => boolean): boolean {
  const i = pool.findIndex(matches);
  if (i < 0) return false;
  pool.splice(i, 1);
  return true;
}

function removedChecks(file: FileDiff): string[] {
  const problems: string[] = [];
  const isTest = /\.(?:test|spec)\./.test(file.path);
  if (file.status === "deleted" && isTest) problems.push(`${file.path}: test file deleted`);

  const added = file.added.map(norm);
  for (const line of file.removed) {
    const tail = expectTail(line);
    if (tail !== undefined) {
      const kept = take(added, (a) => a === norm(line)) || take(added, (a) => expectTail(a) === tail);
      if (!kept) problems.push(`${file.path}: assertion removed or loosened: ${norm(line)}`);
      continue;
    }
    const title = testTitle(line);
    if (title !== undefined && file.status !== "deleted" && !file.added.some((a) => testTitle(a) === title)) {
      problems.push(`${file.path}: test removed or renamed: "${title}"`);
    }
  }
  return problems;
}

function addedChecks(file: FileDiff): string[] {
  const problems: string[] = [];
  const oldTimeouts = file.removed.map(timeoutOf).filter((n): n is number => n !== undefined);
  const ceiling = oldTimeouts.length ? Math.max(...oldTimeouts) : undefined;
  for (const line of file.added) {
    if (SKIP.test(line)) problems.push(`${file.path}: skip/only added: ${norm(line)}`);
    if (RETRY.test(line)) problems.push(`${file.path}: retry added: ${norm(line)}`);
    const timeout = timeoutOf(line);
    if (timeout !== undefined && (ceiling === undefined || timeout > ceiling)) {
      problems.push(`${file.path}: ${ceiling === undefined ? "timeout added" : "timeout raised"} (${timeout} ms): ${norm(line)}`);
    }
  }
  return problems;
}

/** Everything in the diff that weakens a test (canon E-4). An empty list means the fix is clean. */
export function findWeakening(files: FileDiff[]): string[] {
  return files.flatMap((f) => [...removedChecks(f), ...addedChecks(f)]);
}
