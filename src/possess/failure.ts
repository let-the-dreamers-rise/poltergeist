import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Failure, Frame } from "./types.js";

const FRAME = /^\s*at (?:.*? \()?(.+?):(\d+):(\d+)\)?\s*$/;
const COMPARISON = /^expected (.+?) to (?:be|equal|deeply equal|strictly equal) (.+?)(?: \/\/ .*)?$/;

function toProjectPath(raw: string, root: string): string | undefined {
  let p = raw;
  if (p.startsWith("file://")) p = fileURLToPath(p);
  const rel = path.relative(path.resolve(root), path.resolve(p)).split(path.sep).join("/");
  return rel.startsWith("..") || path.isAbsolute(rel) || rel.includes("node_modules") ? undefined : rel;
}

/** Turns a Vitest failure message (message + stack) into a structured failure. */
export function parseFailure(raw: string | undefined, root: string): Failure {
  const lines = (raw ?? "").split(/\r?\n/);
  const head = lines[0] ?? "";
  const kind = head.startsWith("AssertionError") ? "assertion" : "error";
  const message = head.replace(/^\w*Error: /, "");
  const cmp = COMPARISON.exec(message);
  const frames: Frame[] = [];
  for (const line of lines.slice(1)) {
    const m = FRAME.exec(line);
    const file = m && toProjectPath(m[1]!, root);
    if (m && file) frames.push({ file, line: Number(m[2]), column: Number(m[3]) });
  }
  return { kind, message, actual: cmp?.[1], expected: cmp?.[2], frames };
}
