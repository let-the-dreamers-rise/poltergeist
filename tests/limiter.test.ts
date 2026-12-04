import { describe, expect, it } from "vitest";
import { limited, MAX_CONCURRENT_RUNS } from "../src/chaos/limiter.js";

describe("limited", () => {
  it("never runs more than the cap at once, and still finishes every task", async () => {
    let live = 0;
    let peak = 0;
    const task = async (i: number) => {
      live++;
      peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 5));
      live--;
      return i;
    };
    const results = await Promise.all(Array.from({ length: MAX_CONCURRENT_RUNS * 3 }, (_, i) => limited(() => task(i))));
    expect(results).toEqual(Array.from({ length: MAX_CONCURRENT_RUNS * 3 }, (_, i) => i));
    expect(peak).toBe(MAX_CONCURRENT_RUNS);
  });

  it("frees the slot when a task throws", async () => {
    await expect(limited(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(limited(async () => 7)).resolves.toBe(7);
  });

  it("starts an urgent task before the ones already waiting", async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const blockers = Array.from({ length: MAX_CONCURRENT_RUNS }, () => limited(() => gate));
    const queued = limited(async () => { order.push("queued"); });
    const urgent = limited(async () => { order.push("urgent"); }, true);
    release();
    await Promise.all([...blockers, queued, urgent]);
    expect(order).toEqual(["urgent", "queued"]);
  });
});
