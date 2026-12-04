import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseVector, runUnderChaos } from "../src/chaos/index.js";
import { normalizeFile } from "../src/possess/probe.js";
import { minFailuresForE1 } from "../src/possess/search.js";
import { parsePossessArgs } from "../src/possess/command.js";
import { parseScanArgs } from "../src/scan/command.js";
import { colorEnabled } from "../src/scan/render.js";
import { intFlag, readJsonFile, requireDirectory, storablePath } from "../src/util.js";

const cli = (...args: string[]) =>
  spawnSync(process.execPath, ["bin/poltergeist.mjs", ...args], { encoding: "utf8", windowsHide: true });

describe("flag and file validation", () => {
  it("accepts integers at or above the minimum", () => {
    expect(intFlag("runs", "12", 1)).toBe(12);
    expect(intFlag("seed", "0", 0)).toBe(0);
  });

  it("rejects empty, fractional, negative and non-numeric values, naming the flag", () => {
    for (const raw of ["", " ", "1.5", "-3", "abc", "0"]) {
      expect(() => intFlag("runs", raw, 1)).toThrow(`--runs must be an integer >= 1, got "${raw}"`);
    }
  });

  it("reports a missing or damaged JSON file by name", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pg-json-"));
    try {
      const bad = path.join(dir, "bad.json");
      writeFileSync(bad, "{ nope");
      expect(() => readJsonFile(path.join(dir, "none.json"), "Run scan first.")).toThrow(/none\.json not found\. Run scan first\./);
      expect(() => readJsonFile(bad)).toThrow(/bad\.json is not valid JSON/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("requires an existing --root", () => {
    expect(() => requireDirectory("no-such-folder", "--root")).toThrow(/--root "no-such-folder" not found/);
    expect(() => parseScanArgs(["--root", "no-such-folder"])).toThrow(/--root "no-such-folder" not found/);
    expect(() => parseScanArgs(["--runs", "x"])).toThrow(/--runs must be an integer/);
    expect(() => parsePossessArgs(["--from-scan", "--max-probes", "0"])).toThrow(/--max-probes must be an integer >= 1/);
  });

  it("fails clearly when the project root is missing, and on a damaged chaos variable", async () => {
    await expect(runUnderChaos(undefined, undefined, undefined, { root: "no-such-folder" })).rejects.toThrow(/Project root "no-such-folder" not found/);
    expect(() => parseVector("{oops")).toThrow(/POLTERGEIST_CHAOS is not valid JSON/);
    expect(parseVector(undefined)).toBeUndefined();
  });

  it("scales the E-1 threshold from 29 of 30", () => {
    expect(minFailuresForE1(30)).toBe(29);
    expect(minFailuresForE1(10)).toBe(10);
    expect(minFailuresForE1(1)).toBe(1);
  });
});

describe("colour", () => {
  it("honours NO_COLOR and FORCE_COLOR=0, and forces colour on for any other FORCE_COLOR", () => {
    expect(colorEnabled({}, true)).toBe(true);
    expect(colorEnabled({ NO_COLOR: "1" }, true)).toBe(false);
    expect(colorEnabled({ FORCE_COLOR: "0" }, false)).toBe(false);
    expect(colorEnabled({ FORCE_COLOR: "1" }, false)).toBe(true);
  });
});

describe("paths", () => {
  it("stores paths inside the working folder as relative, forward-slash paths", () => {
    const cwd = path.resolve("some", "repo");
    expect(storablePath(path.join(cwd, "haunted-demo"), cwd)).toBe("haunted-demo");
    expect(storablePath(path.join("haunted-demo", "tests"), cwd)).toBe("haunted-demo/tests");
    expect(storablePath(cwd, cwd)).toBe(".");
  });

  it("keeps a path outside the working folder as given", () => {
    const cwd = path.resolve("some", "repo");
    const outside = path.resolve("elsewhere", "demo");
    expect(storablePath(outside, cwd)).toBe(outside);
  });

  it("accepts test files as project-relative, folder-relative, backslash or absolute paths", () => {
    const root = "haunted-demo";
    const want = "tests/a.test.ts";
    expect(normalizeFile("tests/a.test.ts", root)).toBe(want);
    expect(normalizeFile("haunted-demo/tests/a.test.ts", root)).toBe(want);
    expect(normalizeFile(".\\haunted-demo\\tests\\a.test.ts", root)).toBe(want);
    expect(normalizeFile(path.resolve(root, "tests", "a.test.ts"), root)).toBe(want);
  });
});

describe("the command line", () => {
  it("prints the version and help, and exits 0", () => {
    const version = cli("--version");
    expect(version.status).toBe(0);
    expect(version.stdout.trim()).toBe((JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version);
    const help = cli("--help");
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("poltergeist demo");
    expect(cli("scan", "--help").stdout.trim()).toMatch(/^Usage: poltergeist scan/);
  });

  it("names the command's usage when a flag is unknown, and exits 1", () => {
    const r = cli("scan", "--bogus");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/Unknown option '--bogus'/);
    expect(r.stderr).toMatch(/Usage: poltergeist scan/);
  });

  it("rejects an unknown command", () => {
    const r = cli("banish");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Unknown command "banish"');
  });
});
