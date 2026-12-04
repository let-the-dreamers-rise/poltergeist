import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The Vitest config that wraps a project's own config with the chaos setup. */
export const CHAOS_CONFIG = path.join(here, "vitest.chaos.config.ts");

/** First `rel` found in `start` or one of its parent folders. */
export function findUp(start: string, rel: string): string | undefined {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const p = path.join(dir, rel);
    if (existsSync(p)) return p;
    if (path.dirname(dir) === dir) return undefined;
  }
}

const BASE_CONFIG_NAMES = [
  "vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs",
  "vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs",
];

/** The project's own Vitest or Vite config, when it has one in `root`. */
export function findBaseConfig(root: string): string | undefined {
  return BASE_CONFIG_NAMES.map((n) => path.join(root, n)).find(existsSync);
}

/** Vitest's CLI entry: the project's own copy first, then the one that ships with this package. */
export function findVitestBin(root: string): string {
  const rel = path.join("node_modules", "vitest", "vitest.mjs");
  const bin = findUp(root, rel) ?? findUp(here, rel);
  if (!bin) throw new Error(`Vitest not found in ${root} or any parent folder. Run "npm install" in the project, then try again.`);
  return bin;
}

/** The `vitest/node` module of the project's own Vitest, so the tests run on the version the project uses. */
export function resolveVitestNode(root: string): string {
  try {
    return createRequire(path.join(root, "noop.js")).resolve("vitest/node");
  } catch {
    return createRequire(path.join(here, "noop.js")).resolve("vitest/node");
  }
}
