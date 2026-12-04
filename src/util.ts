import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Parses a numeric CLI flag. Rejects anything that is not an integer of at least `min`. */
export function intFlag(flag: string, raw: string, min: number): number {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isInteger(n) || n < min) throw new Error(`--${flag} must be an integer >= ${min}, got "${raw}"`);
  return n;
}

/** Reads and parses a JSON file, naming the file when it is missing or damaged. */
export function readJsonFile<T>(file: string, hint = ""): T {
  if (!existsSync(file)) throw new Error(`${file} not found.${hint ? ` ${hint}` : ""}`);
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err instanceof Error ? err.message : err}`);
  }
}

/** Fails with a clear message when `dir` is not an existing directory. */
export function requireDirectory(dir: string, what: string, existsFn: (p: string) => boolean = existsSync): void {
  if (!existsFn(dir)) throw new Error(`${what} "${dir}" not found (looked in ${path.resolve(dir)}).`);
}

/**
 * The form of a path that is safe to store in a record: relative to `cwd` with forward slashes
 * when it lies inside `cwd`, so records carry no machine-specific absolute path. Other paths stay as given.
 */
export function storablePath(p: string, cwd = process.cwd()): string {
  const rel = path.relative(path.resolve(cwd), path.resolve(cwd, p));
  if (rel === "") return ".";
  if (rel.startsWith("..") || path.isAbsolute(rel)) return p;
  return rel.split(path.sep).join("/");
}
