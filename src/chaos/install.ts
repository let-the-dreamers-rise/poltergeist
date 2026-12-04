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

/**
 * Installs the perturbations described by `vector` on globalThis.
 * Returns a function that restores everything.
 */
export function installChaos(vector: ChaosVector): () => void {
  const g = globalThis as any;
  const restores: Array<() => void> = [];
  const patch = (key: string, value: unknown) => {
    const had = Object.getOwnPropertyDescriptor(g, key);
    Object.defineProperty(g, key, { value, writable: true, configurable: true, enumerable: had?.enumerable ?? false });
    restores.push(() => (had ? Object.defineProperty(g, key, had) : delete g[key]));
  };

  // Real timers, captured before any patching. Used for delays that must not be jittered.
  const realSetTimeout: typeof setTimeout = g.setTimeout;
  const realSetInterval: typeof setInterval = g.setInterval;
  const realSetImmediate: typeof setImmediate = g.setImmediate;
  const realClearImmediate: typeof clearImmediate = g.clearImmediate;

  if (vector.randomSeed !== undefined) {
    const real = Math.random;
    Math.random = mulberry32(vector.randomSeed);
    restores.push(() => { Math.random = real; });
  }

  if (vector.clockOffsetMs !== undefined && vector.clockOffsetMs !== 0) {
    const off = vector.clockOffsetMs;
    const RealDate: DateConstructor = g.Date;
    const shifted = () => RealDate.now() + off;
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
    patch("Date", ChaosDate);
  }

  const jitter = vector.timerJitterMs ?? 0;
  if (jitter > 0) {
    const rnd = mulberry32((vector.seed ^ 0x9e3779b9) >>> 0);
    const extra = () => rnd() * jitter;
    const immediates = new WeakSet<object>();

    const jt = ((fn: AnyFn, delay?: number, ...rest: unknown[]) =>
      realSetTimeout(fn, (Number(delay) || 0) + extra(), ...rest)) as typeof setTimeout;
    const ji = ((fn: AnyFn, delay?: number, ...rest: unknown[]) =>
      realSetInterval(fn, (Number(delay) || 0) + extra(), ...rest)) as typeof setInterval;
    const jim = ((fn: AnyFn, ...rest: unknown[]) => {
      const h = realSetTimeout(fn, extra(), ...rest);
      immediates.add(h as unknown as object);
      return h;
    }) as unknown as typeof setImmediate;
    const jcim = ((h: any) => {
      if (h && immediates.has(h)) clearTimeout(h);
      else realClearImmediate(h);
    }) as typeof clearImmediate;

    for (const [wrapped, real] of [[jt, realSetTimeout], [jim, realSetImmediate]] as const) {
      const custom = (real as any)[Symbol.for("nodejs.util.promisify.custom")];
      if (custom) Object.defineProperty(wrapped, Symbol.for("nodejs.util.promisify.custom"), { value: custom });
    }
    patch("setTimeout", jt);
    patch("setInterval", ji);
    patch("setImmediate", jim);
    patch("clearImmediate", jcim);
  }

  if (vector.fetchLatencyMs && typeof g.fetch === "function") {
    const [min, max] = vector.fetchLatencyMs;
    const rnd = mulberry32((vector.seed ^ 0x85ebca6b) >>> 0);
    const realFetch: typeof fetch = g.fetch;
    patch("fetch", async (...args: Parameters<typeof fetch>) => {
      await new Promise((r) => realSetTimeout(r, min + rnd() * (max - min)));
      return realFetch(...args);
    });
  }

  return () => { while (restores.length) restores.pop()!(); };
}

/** Reads the vector from the environment. With no variable set, installs nothing. */
export function installFromEnv(env: NodeJS.ProcessEnv = process.env): (() => void) | undefined {
  const vector = parseVector(env[CHAOS_ENV]);
  return vector ? installChaos(vector) : undefined;
}

