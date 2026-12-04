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
});
