import path from "node:path";
import { describe, expect, it } from "vitest";
import { demoCommand, demoRoot, pickTarget } from "../src/demo/command.js";
import type { ScanResult, ScanTest } from "../src/scan/scan.js";

const test = (name: string, verdict: ScanTest["verdict"]): ScanTest => ({
  file: "tests/a.test.ts", name, cells: [], failures: verdict === "STABLE" ? 0 : 1, failureRate: 0, verdict,
});
const scanOf = (...tests: ScanTest[]): ScanResult => ({ root: "demo", runs: 12, baseSeed: 1, vectors: [], tests });

describe("demo target", () => {
  it("takes the most haunted test when it has a recorded exorcism", () => {
    const result = scanOf(test("top", "HAUNTED"), test("next", "HAUNTED"));
    expect(pickTarget(result, () => true).name).toBe("top");
  });

  it("falls back to the most haunted test that has one", () => {
    const result = scanOf(test("top", "HAUNTED"), test("next", "HAUNTED"), test("calm", "STABLE"));
    expect(pickTarget(result, (t) => t.name === "next").name).toBe("next");
  });

  it("still possesses the top test when nothing is recorded", () => {
    expect(pickTarget(scanOf(test("top", "HAUNTED"), test("next", "HAUNTED")), () => false).name).toBe("top");
  });

  it("says what to do when nothing is haunted", () => {
    expect(() => pickTarget(scanOf(test("calm", "STABLE")), () => true)).toThrow(/--runs 30/);
  });
});

describe("demo setup", () => {
  it("uses ./haunted-demo when present, else the bundled copy", () => {
    expect(demoRoot("/work", () => true)).toBe("haunted-demo");
    const bundled = demoRoot("/work", () => false);
    expect(path.isAbsolute(bundled)).toBe(true);
    expect(bundled.endsWith("haunted-demo")).toBe(true);
  });

  it("rejects a bad --runs before running anything", async () => {
    await expect(demoCommand(["--runs", "0"])).rejects.toThrow(/--runs must be an integer >= 1/);
  });
});