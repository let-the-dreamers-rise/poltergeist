import { statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CHAOS_CONFIG, findBaseConfig, resolveVitestNode } from "./project.js";
import type { TestOutcome } from "./runner.js";
import { BASE_CONFIG_ENV, CHAOS_ENV, type ChaosVector } from "./types.js";

/**
 * The fast path of `runUnderChaos`, run inside each engine process (pool.ts): one long-lived Vitest per project root, reused for many runs.
 * Starting a Vitest process costs 5 to 10 s on a laptop and about 1 s of that is the test;
 * a reused instance (the Vite server, its transform cache, the config) makes a run about 1 s.
 * Each run gets its own worker thread, so tests still see fresh module state, exactly as in a new process.
 */

/** The parts of Vitest's Node API this file uses. */
interface TestSuite {
  type: "suite" | "module";
  name?: string;
  parent?: TestSuite;
}
interface TestCase {
  name: string;
  parent: TestSuite;
  result(): { state: string; errors?: Array<{ stack?: string; name?: string; message?: string }> };
  diagnostic(): { duration: number } | undefined;
}
interface TestModule {
  moduleId: string;
  children: { allTests(): Iterable<TestCase> };
}
interface ModuleGraph {
  fileToModulesMap: Map<string, unknown>;
}
interface Project {
  vite: { environments: Record<string, { moduleGraph: ModuleGraph }> };
  config: { env?: Record<string, string>; sequence: { shuffle?: unknown; seed?: number } };
}
interface Vitest {
  config: Project["config"];
  state: { clearFiles(project: Project, paths: string[]): void };
  invalidateFile(file: string): void;
  getRootProject(): Project;
  globTestSpecifications(filters: string[]): Promise<unknown[]>;
  runTestSpecifications(specs: unknown[], allTestsRun: boolean): Promise<{ testModules: TestModule[] }>;
  close(): Promise<void>;
}

export const TIMED_OUT = "vitest timed out";

/** The in-process engine cannot run this project (no usable `vitest/node`, an API it lacks...). Callers fall back to one process per run. */
export class EngineUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`in-process Vitest engine unavailable: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

interface Slot {
  vitest: Vitest;
  root: string;
  /** Test files this instance has run. Vitest keeps every past result; they are cleared before the next run. */
  seen: Set<string>;
  /** Modification time of every source file the instance has transformed, at the time it was transformed. */
  mtimes: Map<string, number>;
}

const idle = new Map<string, Slot[]>();
/** Instances are created one at a time: the config reads two environment variables, which are global. */
let creating: Promise<unknown> = Promise.resolve();

async function createSlot(root: string): Promise<Slot> {
  const { createVitest } = (await import(pathToFileURL(resolveVitestNode(root)).href)) as {
    createVitest(mode: string, options: object): Promise<Vitest>;
  };
  const base = findBaseConfig(root);
  const saved = [process.env[CHAOS_ENV], process.env[BASE_CONFIG_ENV]];
  // The config turns the chaos setup on when it sees a vector; each run replaces this one.
  process.env[CHAOS_ENV] = JSON.stringify({ seed: 0 });
  if (base) process.env[BASE_CONFIG_ENV] = base; else delete process.env[BASE_CONFIG_ENV];
  try {
    const vitest = await createVitest("test", { root, watch: false, config: CHAOS_CONFIG, reporters: [], pool: "threads", run: true });
    return { vitest, root, seen: new Set(), mtimes: new Map() };
  } finally {
    for (const [key, value] of [[CHAOS_ENV, saved[0]], [BASE_CONFIG_ENV, saved[1]]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

async function acquire(root: string): Promise<Slot> {
  const free = idle.get(root)?.pop();
  if (free) return free;
  const made = creating.then(() => createSlot(root));
  creating = made.catch(() => undefined);
  try {
    return await made;
  } catch (err) {
    throw new EngineUnavailableError(err);
  }
}

function release(slot: Slot): void {
  const list = idle.get(slot.root) ?? [];
  list.push(slot);
  idle.set(slot.root, list);
}

/** Points the instance at `vector`: the setup file reads it from `env`, and the shuffle comes from the sequence settings. */
function aim(vitest: Vitest, vector: ChaosVector): void {
  const project = vitest.getRootProject();
  for (const config of new Set([vitest.config, project.config])) {
    config.env = { ...config.env, [CHAOS_ENV]: JSON.stringify(vector) };
    config.sequence.shuffle = Boolean(vector.shuffleOrder);
    config.sequence.seed = vector.seed;
  }
}

/**
 * Drops the cached transform of every file changed on disk since the last run. With `watch: false` Vite never
 * notices edits, and the exorcist edits the project between the runs before and after a fix.
 */
function forgetChangedFiles(slot: Slot): void {
  for (const [file, known] of slot.mtimes) {
    if (mtimeOf(file) !== known) slot.vitest.invalidateFile(file);
  }
}

/** Remembers when each transformed file was last modified, right after a run. */
function rememberFiles(slot: Slot): void {
  const project = slot.vitest.getRootProject();
  for (const env of Object.values(project.vite.environments)) {
    for (const file of env.moduleGraph.fileToModulesMap.keys()) slot.mtimes.set(file, mtimeOf(file));
  }
}

const mtimeOf = (file: string): number => statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? -1;

const errorText = (e: { stack?: string; name?: string; message?: string }): string => e.stack ?? `${e.name ?? "Error"}: ${e.message ?? ""}`;

/** "describe title" + " " + "test title", the same full name Vitest's JSON reporter writes. */
function fullName(test: TestCase): string {
  const names = [test.name];
  for (let s: TestSuite | undefined = test.parent; s && s.type === "suite"; s = s.parent) names.unshift(s.name ?? "");
  return names.join(" ");
}

function outcomes(modules: TestModule[], root: string): TestOutcome[] {
  return modules.flatMap((mod) => {
    const file = path.relative(root, mod.moduleId).split(path.sep).join("/");
    return [...mod.children.allTests()].map((test): TestOutcome => {
      const result = test.result();
      const error = result.errors?.[0];
      return {
        file,
        name: fullName(test),
        status: result.state === "passed" ? "passed" : result.state === "failed" ? "failed" : "skipped",
        message: error ? errorText(error) : undefined,
        durationMs: test.diagnostic()?.duration,
      };
    });
  });
}

/**
 * Runs the test files matching `file` (or the whole suite when it is undefined) under `vector` and returns every test's outcome.
 * Throws when the run takes longer than `timeoutMs`; the instance that timed out is closed, not reused.
 */
export async function runInEngine(root: string, file: string | undefined, vector: ChaosVector, timeoutMs: number): Promise<TestOutcome[]> {
  const slot = await acquire(root);
  let timer: NodeJS.Timeout | undefined;
  try {
    aim(slot.vitest, vector);
    const project = slot.vitest.getRootProject();
    slot.vitest.state.clearFiles(project, [...slot.seen]);
    forgetChangedFiles(slot);
    const work = (async () => {
      // Same filter semantics as `vitest run <filter>`: a file path, a folder, or part of a file name.
      const specs = await slot.vitest.globTestSpecifications(file ? [file] : []);
      return slot.vitest.runTestSpecifications(specs, false);
    })();
    work.catch(() => undefined); // a run abandoned after a timeout must not become an unhandled rejection
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(TIMED_OUT)), timeoutMs); });
    const { testModules } = await Promise.race([work, timeout]);
    for (const mod of testModules) slot.seen.add(mod.moduleId);
    rememberFiles(slot);
    release(slot);
    return outcomes(testModules, path.resolve(root));
  } catch (err) {
    void slot.vitest.close().catch(() => undefined);
    throw err instanceof Error && err.message === TIMED_OUT ? err : new EngineUnavailableError(err);
  } finally {
    clearTimeout(timer);
  }
}
