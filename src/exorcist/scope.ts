import path from "node:path";

export const POSSESSED_TEST = /\.possessed\.test\.[cm]?[jt]sx?$/;

/** The files listed under "Files involved" in autopsy.md, plus the test file itself. */
export function autopsyFiles(autopsy: string, testFile: string): string[] {
  const section = autopsy.split(/^## Files involved\s*$/m)[1] ?? "";
  const listed = [...section.matchAll(/^- `([^`]+)`/gm)].map((m) => m[1]!);
  return [...new Set([testFile, ...listed])];
}

const IMPORT = /\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;

/** Resolves a relative import specifier to an existing project file, trying the extensions TypeScript projects use. */
function resolveImport(from: string, spec: string, exists: (file: string) => boolean): string | undefined {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  const stem = base.replace(/\.[cm]?js$/, "");
  return [base, `${stem}.ts`, `${stem}.tsx`, `${base}.ts`, `${base}/index.ts`].find(exists);
}

/**
 * The files a fix may touch: the files the autopsy names, plus the project files they import directly.
 * An autopsy names the frames of the failing stack, and a fix often lives one import away
 * (a failing test calls into a module that no stack frame points at).
 * Imports are read from the unfixed tree, so a fix cannot widen its own scope.
 */
export function allowedFiles(named: string[], read: (file: string) => string | undefined, exists: (file: string) => boolean): Set<string> {
  const allowed = new Set(named);
  for (const file of named) {
    for (const m of (read(file) ?? "").matchAll(IMPORT)) {
      const resolved = resolveImport(file, m[1]!, exists);
      if (resolved) allowed.add(resolved);
    }
  }
  return allowed;
}

/** Changed files outside the allowed set. New `*.possessed.test.ts` files are always allowed. */
export function outOfScope(changed: string[], allowed: Set<string>): string[] {
  return changed.filter((f) => !allowed.has(f) && !POSSESSED_TEST.test(f));
}
