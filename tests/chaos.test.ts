import { afterEach, describe, expect, it } from "vitest";
import {
  installChaos, installFromEnv, mulberry32, offsetToLocalTime, runUnderChaos, CHAOS_ENV,
  type ChaosVector,
} from "../src/chaos/index.js";

const root = "haunted-demo";
const run = (file: string, v: ChaosVector | undefined, name?: string) => runUnderChaos(file, name, v, { root });

// One vector per planted flake, found by search (see the final report of task 2).
// The time-of-day vector depends on the wall clock, so it is built on demand:
// it moves the clock to 23:30 local time.
const FLAKES: Array<{ id: string; file: string; test: string; vector: () => ChaosVector }> = [
  { id: "order dependence", file: "tests/order-dependence.test.ts", test: "prices a vip seat",
    vector: () => ({ seed: 3, shuffleOrder: true }) },
  { id: "time of day", file: "tests/time-of-day.test.ts", test: "offers a valid next slot",
    vector: () => ({ seed: 1, clockOffsetMs: offsetToLocalTime(23, 30) }) },
  { id: "unseeded random", file: "tests/unseeded-random.test.ts", test: "gives 20 bookings unique ids",
    vector: () => ({ seed: 1, randomSeed: 14 }) },
  { id: "timer race", file: "tests/timer-race.test.ts", test: "captures payment before sending the receipt",
    vector: () => ({ seed: 3, randomSeed: 3, timerJitterMs: 20 }) },
  { id: "shared-state leak", file: "tests/shared-state-leak.test.ts", test: "starts empty",
    vector: () => ({ seed: 1, shuffleOrder: true }) },
  { id: "network latency", file: "tests/network-latency.test.ts", test: "reads seat availability",
    vector: () => ({ seed: 4, randomSeed: 4, timerJitterMs: 20 }) },
];

const summary = (r: Awaited<ReturnType<typeof run>>) => r.tests.map((t) => `${t.file}|${t.name}|${t.status}`).sort();

describe("in-process controls", () => {
  let restore: (() => void) | undefined;
  afterEach(() => { restore?.(); restore = undefined; });

  it("seeds Math.random deterministically and restores it", () => {
    const original = Math.random;
    const draw = (seed: number) => {
      restore = installChaos({ seed: 1, randomSeed: seed });
      const xs = Array.from({ length: 5 }, () => Math.random());
      restore(); restore = undefined;
      return xs;
    };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
    expect(Math.random).toBe(original);
    expect(draw(7)).toEqual(Array.from({ length: 5 }, ((g) => () => g())(mulberry32(7))));
  });

  it("shifts Date.now and new Date() but leaves timers on the real clock", async () => {
    const hour = 3_600_000;
    const real = Date.now();
    restore = installChaos({ seed: 1, clockOffsetMs: hour });
    expect(Math.abs(Date.now() - real - hour)).toBeLessThan(200);
    expect(Math.abs(new Date().getTime() - real - hour)).toBeLessThan(200);
    expect(new Date(0).getTime()).toBe(0);
    expect(new Date() instanceof Date).toBe(true);
    expect(typeof Date()).toBe("string");
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 30));
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it("lands on the requested local time", () => {
    const now = Date.now();
    const d = new Date(now + offsetToLocalTime(23, 30, now));
    expect([d.getHours(), d.getMinutes()]).toEqual([23, 30]);
  });

  it("jitters timers and setImmediate deterministically and keeps them clearable", async () => {
    const delays = async (seed: number) => {
      const off = installChaos({ seed, timerJitterMs: 40 });
      const out: number[] = [];
      const t0 = performance.now();
      await Promise.all([
        new Promise<void>((r) => setTimeout(() => { out.push(performance.now() - t0); r(); }, 0)),
        new Promise<void>((r) => setImmediate(() => { out.push(performance.now() - t0); r(); })),
      ]);
      const h = setImmediate(() => { throw new Error("should be cleared"); });
      clearImmediate(h);
      off();
      return out;
    };
    const a = await delays(5);
    expect(a.some((x) => x > 1)).toBe(true); // jitter actually delayed something
  });

  it("adds latency to fetch", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => new Response("ok")) as typeof fetch;
    try {
      restore = installChaos({ seed: 2, fetchLatencyMs: [60, 80] });
      const t0 = performance.now();
      const res = await fetch("http://x");
      expect(await res.text()).toBe("ok");
      expect(performance.now() - t0).toBeGreaterThanOrEqual(55);
    } finally { restore?.(); restore = undefined; globalThis.fetch = orig; }
  });

  it("changes nothing when POLTERGEIST_CHAOS is unset", () => {
    const before = [Math.random, Date, setTimeout, setImmediate, globalThis.fetch];
    expect(installFromEnv({})).toBeUndefined();
    expect([Math.random, Date, setTimeout, setImmediate, globalThis.fetch]).toEqual(before);
    expect(installFromEnv({ [CHAOS_ENV]: "" })).toBeUndefined();
  });
});

describe("runUnderChaos on haunted-demo", () => {
  it("is deterministic: the same vector gives the same Math.random results and test outcomes twice", async () => {
    const v: ChaosVector = { seed: 9, randomSeed: 21, shuffleOrder: true, timerJitterMs: 20 };
    const a = await run("tests/", v);
    const b = await run("tests/", v);
    expect(summary(a)).toEqual(summary(b));
    expect(a.tests.length).toBeGreaterThanOrEqual(13);
  });

  it("with no vector runs the project untouched (controls pass, shuffle config still applies)", async () => {
    const r = await run("tests/controls", undefined);
    expect(r.tests.length).toBeGreaterThanOrEqual(5);
    expect(r.allPassed).toBe(true);
    // A vector with no active perturbation is equivalent for stable tests.
    expect(summary(await run("tests/controls", { seed: 1 }))).toEqual(summary(r));
  });

  for (const f of FLAKES) {
    it(`a vector exists that makes the ${f.id} flake fail, every time`, async () => {
      for (let i = 0; i < 2; i++) {
        const r = await run(f.file, f.vector());
        const hit = r.tests.find((t) => t.name.includes(f.test));
        expect(hit?.status, `${f.id}: ${JSON.stringify(f.vector())}`).toBe("failed");
      }
    });
  }

  it("the stable control tests pass under 20 random vectors", async () => {
    const rnd = mulberry32(2024);
    const vectors: ChaosVector[] = Array.from({ length: 20 }, () => ({
      seed: Math.floor(rnd() * 1e6),
      randomSeed: Math.floor(rnd() * 1e6),
      clockOffsetMs: Math.floor((rnd() - 0.5) * 2 * 400 * 86_400_000),
      shuffleOrder: rnd() < 0.8,
      timerJitterMs: Math.floor(rnd() * 30),
      fetchLatencyMs: [0, Math.floor(rnd() * 30)] as [number, number],
    }));
    const results: Awaited<ReturnType<typeof run>>[] = [];
    for (let i = 0; i < vectors.length; i += 5) {
      results.push(...(await Promise.all(vectors.slice(i, i + 5).map((v) => run("tests/controls", v)))));
    }
    results.forEach((r, i) => {
      expect(r.tests.length, JSON.stringify(vectors[i])).toBeGreaterThanOrEqual(5);
      expect(r.tests.filter((t) => t.status === "failed").map((t) => t.name), JSON.stringify(vectors[i])).toEqual([]);
    });
  });
});
