import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseScanArgs, writeScanJson } from "../src/scan/command.js";
import { colorEnabled, renderScan } from "../src/scan/render.js";
import { scan, verdictOf, type ScanResult } from "../src/scan/scan.js";
import { randomVector } from "../src/scan/vector.js";

const fake: ScanResult = {
  root: "demo", runs: 4, baseSeed: 1, vectors: [],
  tests: [
    { file: "a.test.ts", name: "flaky one", cells: ["pass", "fail", "pass", "pass"], failures: 1, failureRate: 0.25, verdict: "HAUNTED" },
    { file: "a.test.ts", name: "always bad", cells: ["fail", "fail", "fail", "fail"], failures: 4, failureRate: 1, verdict: "POSSESSED" },
    { file: "a.test.ts", name: "fine", cells: ["pass", "pass", "pass", "pass"], failures: 0, failureRate: 0, verdict: "STABLE" },
  ],
};

describe("scan units", () => {
  it("derives verdicts", () => {
    expect(verdictOf(0, 5)).toBe("STABLE");
    expect(verdictOf(2, 5)).toBe("HAUNTED");
    expect(verdictOf(5, 5)).toBe("POSSESSED");
  });

  it("builds the same vector for the same seed and index", () => {
    expect(randomVector(1, 3)).toEqual(randomVector(1, 3));
    expect(randomVector(1, 3)).not.toEqual(randomVector(1, 4));
  });

  it("parses args with defaults and rejects bad numbers", () => {
    expect(parseScanArgs([])).toMatchObject({ root: "haunted-demo", runs: 30, baseSeed: 1 });
    expect(parseScanArgs(["--runs", "5", "-t", "x", "--file", "f.ts"])).toMatchObject({ runs: 5, testName: "x", file: "f.ts" });
    expect(() => parseScanArgs(["--runs", "0"])).toThrow(/--runs must be an integer >= 1/);
  });

  it("renders plain text with a NO_COLOR fallback", () => {
    const text = renderScan(fake, { color: false });
    expect(text).not.toContain("\x1b[");
    expect(text).toContain("☠☠☠☠");
    expect(text).toContain("HAUNTED");
    expect(text).toContain("1 haunted, 1 possessed, 1 stable of 3 tests over 4 runs");
    expect(colorEnabled({ NO_COLOR: "1" }, true)).toBe(false);
    expect(colorEnabled({}, true)).toBe(true);
    expect(colorEnabled({}, false)).toBe(false);
  });

  it("renders ANSI color when enabled", () => {
    expect(renderScan(fake, { color: true })).toContain("\x1b[");
  });

  it("writes scan.json", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "scan-"));
    const out = path.join(dir, "nested", "scan.json");
    try {
      writeScanJson(fake, out);
      expect(existsSync(out)).toBe(true);
      expect(JSON.parse(readFileSync(out, "utf8")).tests).toHaveLength(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("scan over haunted-demo", () => {
  it("flags every planted flake at least once and never a control (fixed seeds)", async () => {
    const result = await scan({ root: "haunted-demo", runs: 12, baseSeed: 1 });
    expect(result.vectors).toHaveLength(12);
    const flagged = result.tests.filter((t) => t.verdict !== "STABLE").map((t) => t.name);
    for (const name of [
      "prices a vip seat", "offers a valid next slot", "gives 20 bookings unique ids",
      "captures payment before sending the receipt", "starts empty", "reads seat availability",
    ]) expect(flagged.some((f) => f.endsWith(name)), name).toBe(true);
    for (const t of result.tests.filter((t) => t.file.endsWith("controls.test.ts"))) expect(t.verdict, t.name).toBe("STABLE");
    expect(result.tests[0]!.verdict).not.toBe("STABLE");
  });

  it("filters by file and test name", async () => {
    const result = await scan({ root: "haunted-demo", runs: 2, baseSeed: 1, file: "tests/controls.test.ts", testName: "totals a fresh cart" });
    expect(result.tests.map((t) => t.name)).toEqual(["stable controls totals a fresh cart"]);
  });
});
