import fc from "fast-check";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { renderAutopsy } from "../src/possess/autopsy.js";
import { activePerturbations, chaosVectorArbitrary } from "../src/possess/arbitrary.js";
import { mostHaunted, parsePossessArgs } from "../src/possess/command.js";
import { parseFailure } from "../src/possess/failure.js";
import { possess, slugify } from "../src/possess/possess.js";
import { shrinkNeighbours } from "../src/possess/search.js";
import { anchorClock, findOutcome, normalizeFile } from "../src/possess/probe.js";
import { diffVectors, renderStrips } from "../src/possess/render.js";
import type { ScanResult } from "../src/scan/scan.js";
import type { Possession } from "../src/possess/types.js";

const root = "haunted-demo";
const STACK = [
  "AssertionError: expected '24:00' to be '00:00' // Object.is equality",
  `    at ${path.resolve(root, "src/slots.ts").replace(/\\/g, "/")}:7:3`,
  `    at ${path.resolve(root, "tests/time-of-day.test.ts").replace(/\\/g, "/")}:10:5`,
  "    at file:///C:/proj/node_modules/vitest/dist/chunks/run.js:1695:35",
].join("\n");

describe("possess units", () => {
  it("parses a Vitest failure into message, expected/actual and project frames", () => {
    const f = parseFailure(STACK, root);
    expect(f).toMatchObject({ kind: "assertion", message: "expected '24:00' to be '00:00' // Object.is equality", actual: "'24:00'", expected: "'00:00'" });
    expect(f.frames).toEqual([
      { file: "src/slots.ts", line: 7, column: 3 },
      { file: "tests/time-of-day.test.ts", line: 10, column: 5 },
    ]);
    expect(parseFailure("Error: catalog not loaded", root)).toMatchObject({ kind: "error", message: "catalog not loaded", frames: [] });
  });

  it("slugifies file and test name", () => {
    expect(slugify("tests/order-dependence.test.ts", "catalog > prices a vip seat")).toBe("order-dependence--catalog-prices-a-vip-seat");
  });

  it("normalizes file paths and anchors the clock to the present", () => {
    expect(normalizeFile("haunted-demo\\tests\\a.test.ts", "haunted-demo")).toBe("tests/a.test.ts");
    expect(normalizeFile("./tests/a.test.ts", "haunted-demo")).toBe("tests/a.test.ts");
    expect(anchorClock({ seed: 1, clockOffsetMs: 5_000 }, 1_000, 3_000).clockOffsetMs).toBe(3_000);
    const plain = { seed: 1 };
    expect(anchorClock(plain, 0, 99)).toBe(plain);
  });

  it("finds one test, and explains zero or several matches", () => {
    const tests = [
      { file: "a.test.ts", name: "x does a", status: "passed" as const },
      { file: "a.test.ts", name: "x does b", status: "failed" as const },
    ];
    const target = { root, file: "a.test.ts", name: "does b" };
    expect(findOutcome(tests, target).status).toBe("failed");
    expect(() => findOutcome(tests, { ...target, name: "nope" })).toThrow(/No test named "nope".*"x does a"/);
    expect(() => findOutcome(tests, { ...target, name: "does" })).toThrow(/matches 2 tests/);
    expect(() => findOutcome(tests, { ...target, file: "b.test.ts" })).toThrow(/No tests ran in "b.test.ts"/);
  });

  it("generates vectors that always carry the determinism controls", () => {
    const sample = fc.sample(chaosVectorArbitrary(Date.now()), { numRuns: 50, seed: 3 });
    for (const v of sample) {
      expect(typeof v.seed).toBe("number");
      expect(typeof v.randomSeed).toBe("number");
    }
    expect(new Set(sample.flatMap(activePerturbations))).toEqual(new Set(["shuffleOrder", "timerJitterMs", "clockOffsetMs", "fetchLatencyMs"]));
  });

  it("proposes the one-edit shrinks: each perturbation dropped, each seed zeroed", () => {
    const v = { seed: 5, randomSeed: 0, shuffleOrder: true as const, timerJitterMs: 9 };
    expect(shrinkNeighbours(v)).toEqual([{ seed: 5, randomSeed: 0, timerJitterMs: 9 }, { seed: 5, randomSeed: 0, shuffleOrder: true }, { seed: 0, randomSeed: 0, shuffleOrder: true, timerJitterMs: 9 }]);
  });

  it("describes what shrinking changed", () => {
    expect(diffVectors({ seed: 5, randomSeed: 1, shuffleOrder: true, timerJitterMs: 9 }, { seed: 0, randomSeed: 1, shuffleOrder: true }))
      .toEqual(["seed 5 → 0", "drop timerJitterMs"]);
  });

  it("parses args and rejects incomplete ones", () => {
    expect(parsePossessArgs(["--file", "f.ts", "-t", "name"])).toMatchObject({ file: "f.ts", testName: "name", fastCheckSeed: 1, maxProbes: 60 });
    expect(parsePossessArgs(["--from-scan"]).fromScan).toBe(true);
    expect(() => parsePossessArgs([])).toThrow(/Give --file and -t, or --from-scan/);
    expect(() => parsePossessArgs(["--from-scan", "--seed", "x"])).toThrow(/--seed must be an integer/);
  });

  it("picks the most haunted test from a scan, and refuses a clean scan", () => {
    const test = (name: string, verdict: "HAUNTED" | "STABLE") => ({ file: "a.test.ts", name, cells: [], failures: 0, failureRate: 0, verdict });
    const scan = (tests: ScanResult["tests"]): ScanResult => ({ root, runs: 3, baseSeed: 1, vectors: [], tests });
    expect(mostHaunted(scan([test("bad", "HAUNTED"), test("ok", "STABLE")])).name).toBe("bad");
    expect(() => mostHaunted(scan([test("ok", "STABLE")]))).toThrow(/Nothing is haunted/);
  });

  it("renders the strips and the autopsy timeline", () => {
    const plain = { color: false };
    const strips = renderStrips([false, true, false], [true, true, true], plain);
    expect(strips).toContain("█☠█  1 in 3");
    expect(strips).toContain("☠☠☠  3 in 3");
    const possession: Possession = {
      version: 1, target: { root, file: "tests/time-of-day.test.ts", name: "x", fullName: "offers a valid next slot" },
      vector: { seed: 0, randomSeed: 0, clockOffsetMs: 3_600_000 }, createdAt: Date.UTC(2026, 0, 1),
      failure: parseFailure(STACK, root), reproduction: { failures: 30, runs: 30, meetsE1: true },
      search: { fastCheckSeed: 1, probes: 3, shrinkSteps: 1 }, replay: "npx poltergeist replay p.json",
    };
    const md = renderAutopsy(possession);
    expect(md).toMatch(/1\. \*\*Perturbations active\.\*\*[\s\S]*clock shifted so the run starts at \d\d:\d\d local time/);
    expect(md).toMatch(/2\. \*\*Code reached\.\*\* `src\/slots\.ts:7`/);
    expect(md).toMatch(/3\. \*\*Assertion failed\.\*\* `tests\/time-of-day\.test\.ts:10`[\s\S]*expected '00:00', actual '24:00'/);
    expect(md).toContain("- `src/slots.ts`");
  });
});

// These run the real haunted-demo under Vitest dozens of times each (minutes, not seconds).
describe("possess finds and shrinks the planted ghosts", () => {
  const out = mkdtempSync(path.join(tmpdir(), "poltergeist-possess-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  const search = (file: string, name: string) => ({
    target: { root, file, name }, fastCheckSeed: 1, maxProbes: 60, now: Date.UTC(2026, 5, 1, 9, 0),
  });

  async function expectPossession(file: string, name: string, active: string[], dir: string) {
    const { possession, written } = await possess(search(file, name), path.join(out, dir));
    expect(possession.reproduction.failures).toBeGreaterThanOrEqual(29);
    expect(possession.reproduction.meetsE1).toBe(true);
    expect(activePerturbations(possession.vector)).toEqual(active);
    expect(possession.failure.message).not.toBe("");
    expect(possession.failure.frames.map((f) => f.file)).toContain(file);
    const saved = JSON.parse(readFileSync(written.possession, "utf8")) as Possession;
    expect(saved.vector).toEqual(possession.vector);
    expect(saved.replay).toContain("poltergeist replay");
    expect(readFileSync(written.autopsy, "utf8")).toContain("## Timeline");
    return possession;
  }

  // Between 23:00 and 23:59 local time the real clock already breaks the test, so the shrink rightly drops the clock shift too.
  it.concurrent("time of day: only the clock shift remains (nothing, during the 23rd hour)", () =>
    expectPossession("tests/time-of-day.test.ts", "offers a valid next slot", new Date().getHours() === 23 ? [] : ["clockOffsetMs"], "tod").then((p) => {
      expect(p.failure.message).toContain("24");
    }), 600_000);

  it.concurrent("unseeded random: only the Math.random seed remains", () =>
    expectPossession("tests/unseeded-random.test.ts", "gives 20 bookings unique ids", [], "rand"), 600_000);

  it.concurrent("shared state leak: fails in file order, no perturbation needed", () =>
    expectPossession("tests/shared-state-leak.test.ts", "starts empty", [], "leak"), 600_000);

  it.concurrent("order dependence: only the shuffle remains, identically for a fixed fast-check seed", async () => {
    const a = await expectPossession("tests/order-dependence.test.ts", "prices a vip seat", ["shuffleOrder"], "order-a");
    const b = await expectPossession("tests/order-dependence.test.ts", "prices a vip seat", ["shuffleOrder"], "order-b");
    expect(b.vector).toEqual(a.vector);
    expect(b.search.shrinkSteps).toBe(a.search.shrinkSteps);
  }, 900_000);
});