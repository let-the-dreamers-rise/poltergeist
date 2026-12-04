import type { ChaosVector } from "./types.js";
import { CHAOS_ENV, parseVector } from "./types.js";

/** mulberry32: small, fast, deterministic PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Milliseconds from now until the next local wall-clock time hh:mm (strictly in the future). */
export function offsetToLocalTime(hour: number, minute = 0, now = Date.now()): number {
  const d = new Date(now);
  d.setHours(hour, minute, 0, 0);
  let target = d.getTime();
  if (target <= now) {
    d.setDate(d.getDate() + 1);
    d.setHours(hour, minute, 0, 0);
    target = d.getTime();
  }
  return target - now;
}

type AnyFn = (...args: any[]) => any;

/** Replaces `globalThis[key]` and records how to put the original back. */
type Patch = (key: string, value: unknown) => void;

/** The real timers, captured before any patching. Used for delays that must not be jittered. */
interface RealTimers {
  setTimeout: typeof setTimeout;
  setInterval: typeof setInterval;
  setImmediate: typeof setImmediate;
  clearImmediate: typeof clearImmediate;
}

/** `new Date()` and `Date.now()` read the real clock plus `offset`; `new Date(x)` and `Date.UTC` are untouched. */
function shiftedDate(RealDate: DateConstructor, offset: number): DateConstructor {
  const shifted = () => RealDate.now() + offset;
  const ChaosDate: DateConstructor = new Proxy(RealDate, {
    construct(target, args, newTarget): object {
      if (args.length === 0) return new target(shifted());
      return Reflect.construct(target, args, newTarget === ChaosDate ? target : newTarget);
    },
    apply() { return new RealDate(shifted()).toString(); },
    get(target, key, receiver) {
      if (key === "now") return shifted;
      return Reflect.get(target, key, receiver);
    },
  });
  return ChaosDate;
}

/** Adds seeded 0..`jitter` ms to setTimeout, setInterval and setImmediate. */
function installTimerJitter(vector: ChaosVector, jitter: number, real: RealTimers, patch: Patch): void {
  const rnd = mulberry32((vector.seed ^ 0x9e3779b9) >>> 0);
  const extra = () => rnd() * jitter;
  const immediates = new WeakSet<object>();

  const jt = ((fn: AnyFn, delay?: number, ...rest: unknown[]) =>
    real.setTimeout(fn, (Number(delay) || 0) + extra(), ...rest)) as typeof setTimeout;
  const ji = ((fn: AnyFn, delay?: number, ...rest: unknown[]) =>
    real.setInterval(fn, (Number(delay) || 0) + extra(), ...rest)) as typeof setInterval;
  const jim = ((fn: AnyFn, ...rest: unknown[]) => {
    const h = real.setTimeout(fn, extra(), ...rest);
    immediates.add(h as unknown as object);
    return h;
  }) as unknown as typeof setImmediate;
  const jcim = ((h: any) => {
    if (h && immediates.has(h)) clearTimeout(h);
    else real.clearImmediate(h);
  }) as typeof clearImmediate;

  for (const [wrapped, original] of [[jt, real.setTimeout], [jim, real.setImmediate]] as const) {
    const custom = (original as any)[Symbol.for("nodejs.util.promisify.custom")];
    if (custom) Object.defineProperty(wrapped, Symbol.for("nodejs.util.promisify.custom"), { value: custom });
  }
  patch("setTimeout", jt);
  patch("setInterval", ji);
  patch("setImmediate", jim);
  patch("clearImmediate", jcim);
}

/** Waits a seeded random time in [min, max] ms before every fetch. */
function installFetchLatency(vector: ChaosVector, [min, max]: [number, number], realSetTimeout: typeof setTimeout, patch: Patch): void {
  const rnd = mulberry32((vector.seed ^ 0x85ebca6b) >>> 0);
  const realFetch: typeof fetch = (globalThis as any).fetch;
  patch("fetch", async (...args: Parameters<typeof fetch>) => {
    await new Promise((r) => realSetTimeout(r, min + rnd() * (max - min)));
    return realFetch(...args);
  });
}

/**
 * Installs the perturbations described by `vector` on globalThis.
 * Returns a function that restores everything.
 */
export function installChaos(vector: ChaosVector): () => void {
  const g = globalThis as any;
  const restores: Array<() => void> = [];
  const patch: Patch = (key, value) => {
    const had = Object.getOwnPropertyDescriptor(g, key);
    Object.defineProperty(g, key, { value, writable: true, configurable: true, enumerable: had?.enumerable ?? false });
    restores.push(() => (had ? Object.defineProperty(g, key, had) : delete g[key]));
  };
  const real: RealTimers = { setTimeout: g.setTimeout, setInterval: g.setInterval, setImmediate: g.setImmediate, clearImmediate: g.clearImmediate };

  if (vector.randomSeed !== undefined) {
    const original = Math.random;
    Math.random = mulberry32(vector.randomSeed);
    restores.push(() => { Math.random = original; });
  }
  if (vector.clockOffsetMs !== undefined && vector.clockOffsetMs !== 0) patch("Date", shiftedDate(g.Date, vector.clockOffsetMs));
  if ((vector.timerJitterMs ?? 0) > 0) installTimerJitter(vector, vector.timerJitterMs!, real, patch);
  if (vector.fetchLatencyMs && typeof g.fetch === "function") installFetchLatency(vector, vector.fetchLatencyMs, real.setTimeout, patch);

  return () => { while (restores.length) restores.pop()!(); };
}
/** Reads the vector from the environment. With no variable set, installs nothing. */
export function installFromEnv(env: NodeJS.ProcessEnv = process.env): (() => void) | undefined {
  const vector = parseVector(env[CHAOS_ENV]);
  return vector ? installChaos(vector) : undefined;
}

