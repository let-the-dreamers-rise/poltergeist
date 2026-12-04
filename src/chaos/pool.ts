import { fork, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EngineUnavailableError } from "./engine.js";
import type { TestOutcome } from "./runner.js";
import type { ChaosVector } from "./types.js";

/**
 * A few child processes, each with a warm in-process Vitest (see engine.ts). One process runs about one
 * test file per second, bound by its main thread, so several of them run side by side.
 */
export const POOL_SIZE = Math.max(1, Math.min(4, os.cpus().length >> 2));

export interface EngineJob {
  id: number;
  root: string;
  file?: string;
  vector: ChaosVector;
  timeoutMs: number;
}

export type EngineReply = { id: number; tests: TestOutcome[] } | { id: number; error: string; unavailable: boolean };

interface Pending {
  job: EngineJob;
  resolve: (tests: TestOutcome[]) => void;
  reject: (err: Error) => void;
}

interface Worker {
  child: ChildProcess;
  busy?: Pending;
}

/** An idle engine process must not keep this process alive; a busy one must, until its reply arrives. */
function hold(worker: Worker, busy: boolean): void {
  const handles = [worker.child, worker.child.channel].filter((h) => h !== undefined && h !== null);
  for (const h of handles) (busy ? h.ref() : h.unref());
}

const here = path.dirname(fileURLToPath(import.meta.url));
const workers: Worker[] = [];
const queue: Pending[] = [];
let nextId = 1;

/** Starts a child that runs engine-worker.ts through tsx, so it works from source like the CLI itself. */
function spawnWorker(): Worker {
  const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
  const child = fork(path.join(here, "engine-worker.ts"), [], { execArgv: ["--import", tsx], stdio: ["ignore", "ignore", "inherit", "ipc"], windowsHide: true });
  const worker: Worker = { child };
  child.on("message", (reply: EngineReply) => {
    const pending = worker.busy;
    if (!pending || pending.job.id !== reply.id) return;
    worker.busy = undefined;
    hold(worker, false);
    if ("tests" in reply) pending.resolve(reply.tests);
    else pending.reject(reply.unavailable ? new EngineUnavailableError(reply.error) : new Error(reply.error));
    dispatch();
  });
  child.on("exit", (code) => {
    workers.splice(workers.indexOf(worker), 1);
    worker.busy?.reject(new EngineUnavailableError(`engine process exited with code ${code}`));
    dispatch();
  });
  child.on("error", () => undefined); // reported through "exit"
  workers.push(worker);
  return worker;
}

function dispatch(): void {
  while (queue.length) {
    const worker = workers.find((w) => !w.busy) ?? (workers.length < POOL_SIZE ? spawnWorker() : undefined);
    if (!worker) return;
    const pending = queue.shift()!;
    worker.busy = pending;
    hold(worker, true);
    worker.child.send(pending.job);
  }
}

/** Runs one job on the next free engine process. An `urgent` job goes to the front of the queue. */
export function runInPool(root: string, file: string | undefined, vector: ChaosVector, timeoutMs: number, urgent = false): Promise<TestOutcome[]> {
  return new Promise((resolve, reject) => {
    const pending: Pending = { job: { id: nextId++, root, file, vector, timeoutMs }, resolve, reject };
    if (urgent) queue.unshift(pending); else queue.push(pending);
    dispatch();
  });
}

/** Stops every engine process. Jobs still queued are rejected. */
export function closePool(): void {
  for (const p of queue.splice(0)) p.reject(new Error("engine pool closed"));
  for (const w of [...workers]) if (w.child.connected) w.child.disconnect();
}
