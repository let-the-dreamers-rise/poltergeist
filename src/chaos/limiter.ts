import os from "node:os";

/** Most Vitest child processes alive at once, across everything in this process. */
export const MAX_CONCURRENT_RUNS = Math.max(2, Math.min(8, os.cpus().length >> 1));

let active = 0;
const waiting: Array<() => void> = [];

/**
 * Runs `task` once a slot is free. Callers (the scan, the possess search and its
 * confirmation) all start child Vitest runs; without one shared cap they pile up
 * and each run starves past its timeout.
 */
export async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT_RUNS) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await task();
  } finally {
    active--;
    waiting.shift()?.();
  }
}
