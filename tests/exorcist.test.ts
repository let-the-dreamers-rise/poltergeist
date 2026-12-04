import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { newFileDiff, parseDiff } from "../src/exorcist/diff.js";
import { changesOutside, git } from "../src/exorcist/git.js";
import { buildPrompt, findKiroCli, kiroArgs } from "../src/exorcist/kiro.js";
import { renderChecks, renderVerdict } from "../src/exorcist/render.js";
import { replayExorcism } from "../src/exorcist/runner.js";
import { allowedFiles, autopsyFiles } from "../src/exorcist/scope.js";
import type { CheckResult, ExorcismRecord } from "../src/exorcist/types.js";
import { checkE4, checkE5, requiredPins } from "../src/exorcist/verify.js";
import { expectTail } from "../src/exorcist/weaken.js";
import type { Possession } from "../src/possess/types.js";

/** A one-hunk `git diff` for a modified file. */
const modify = (file: string, removed: string[], added: string[]) =>
  [
    `diff --git a/${file} b/${file}`, "index 111..222 100644", `--- a/${file}`, `+++ b/${file}`, "@@ -1,9 +1,9 @@",
    ...removed.map((l) => `-${l}`), ...added.map((l) => `+${l}`), "",
  ].join("\n");

const TEST = "tests/unseeded-random.test.ts";
const POSSESSED = "tests/unseeded-random.possessed.test.ts";
const goodFix = [
  modify("src/ids.ts", ["export const newBookingId = () => String(Math.floor(Math.random() * 1000));"], ["export const newBookingId = () => crypto.randomUUID();"]),
  newFileDiff(POSSESSED, 'import { expect, it } from "vitest";\nit("pins seed 55988", () => {\n  expect(1).toBe(1);\n});\n'),
].join("");

const AUTOPSY = [
  "# Autopsy: gives 20 bookings unique ids", "", "## Files involved", "", `- \`${TEST}\``, "",
].join("\n");
const IDS_TEST_SOURCE = 'import { newBookingId } from "../src/ids.js";\nit("x", () => {});\n';
const allowed = allowedFiles(autopsyFiles(AUTOPSY, TEST), (f) => (f === TEST ? IDS_TEST_SOURCE : undefined), (f) => f === "src/ids.ts");

describe("diff parsing", () => {
  it("splits files and separates added from removed lines", () => {
    const files = parseDiff(goodFix);
    expect(files.map((f) => [f.path, f.status])).toEqual([["src/ids.ts", "modified"], [POSSESSED, "added"]]);
    expect(files[0]!.removed).toHaveLength(1);
    expect(files[1]!.added[0]).toContain("import");
  });

  it("ignores a byte order mark at the start of a line", () => {
    const [f] = parseDiff(modify("a.ts", ["a"], ["\uFEFFimport x;"]));
    expect(f!.added).toEqual(["import x;"]);
  });

  it("does not mistake a removed line starting with dashes for a file header", () => {
    const [f] = parseDiff(modify("a.ts", ["-- sql comment"], ["x"]));
    expect(f!.removed).toEqual(["-- sql comment"]);
  });
});

describe("E-4: the test is not weakened", () => {
  it("accepts a root-cause fix with a new regression test", () => {
    expect(checkE4(parseDiff(goodFix))).toMatchObject({ id: "E-4", pass: true });
  });

  it("accepts an assertion whose subject changed but whose matcher did not", () => {
    const diff = modify(TEST, ["  expect(ids.size).toBe(20);"], ["  expect(unique(ids).size).toBe(20);"]);
    expect(checkE4(parseDiff(diff)).pass).toBe(true);
  });

  it("rejects a loosened assertion", () => {
    const diff = modify(TEST, ["  expect(ids.size).toBe(20);"], ["  expect(ids.size).toBeGreaterThan(15);"]);
    const c = checkE4(parseDiff(diff));
    expect(c.pass).toBe(false);
    expect(c.evidence).toContain("assertion removed or loosened");
  });

  it("rejects a deleted assertion", () => {
    expect(checkE4(parseDiff(modify(TEST, ["  expect(ids.size).toBe(20);"], []))).pass).toBe(false);
  });

  it("rejects .skip and .only", () => {
    for (const added of ['it.skip("gives 20 bookings unique ids", () => {', 'it.only("gives 20 bookings unique ids", () => {']) {
      const c = checkE4(parseDiff(modify(TEST, ['it("gives 20 bookings unique ids", () => {'], [added])));
      expect(c.pass, added).toBe(false);
      expect(c.evidence).toContain("skip/only");
    }
  });

  it("rejects retries", () => {
    const c = checkE4(parseDiff(modify("vitest.config.ts", ["  test: {"], ["  test: { retry: 3,"])));
    expect(c.pass).toBe(false);
    expect(c.evidence).toContain("retry added");
    expect(checkE4(parseDiff(modify(TEST, ["});"], ["}, { repeats: 5 });"]))).pass).toBe(false);
    expect(checkE4(parseDiff(modify(TEST, [], ["jest.retryTimes(3);"]))).pass).toBe(false);
  });

  it("does not read retry words in comments as a retry (live unseeded-random run, revision 1)", () => {
    const comment = "// Ids are drawn from a shuffled pool of all 1000 values, so no id repeats";
    const lines = [comment, " * retries are not needed", "const pool = shuffle(ids); // no retry here"];
    expect(checkE4(parseDiff(modify("src/ids.ts", [], lines)))).toMatchObject({ pass: true });
  });

  it("rejects a longer timeout, and a new one", () => {
    const raised = modify("vitest.config.ts", ["  testTimeout: 5000,"], ["  testTimeout: 30000,"]);
    expect(checkE4(parseDiff(raised)).evidence).toContain("timeout raised");
    const added = modify(TEST, ["});"], ["}, 20000);"]);
    expect(checkE4(parseDiff(added)).evidence).toContain("timeout added");
  });

  it("allows a shorter timeout", () => {
    expect(checkE4(parseDiff(modify("vitest.config.ts", ["  testTimeout: 5000,"], ["  testTimeout: 1000,"]))).pass).toBe(true);
  });

  it("rejects a deleted test file and a removed test", () => {
    const deleted = ["diff --git a/tests/a.test.ts b/tests/a.test.ts", "deleted file mode 100644", "--- a/tests/a.test.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@", '-it("a", () => {', "-});", ""].join("\n");
    expect(checkE4(parseDiff(deleted)).evidence).toContain("test file deleted");
    const removed = modify(TEST, ['it("gives 20 bookings unique ids", () => {'], ['it("something else", () => {']);
    expect(checkE4(parseDiff(removed)).evidence).toContain("test removed or renamed");
  });

  it("reads the matcher chain of an expect line", () => {
    expect(expectTail("  expect(f(a, b)).toBe(20); // note")).toBe(".toBe(20)");
    expect(expectTail("const x = 1;")).toBeUndefined();
  });
});

describe("E-5: only autopsy files change", () => {
  it("names the test file and the modules it imports", () => {
    expect([...allowed].sort()).toEqual(["src/ids.ts", TEST]);
  });

  it("accepts the fix and its regression test", () => {
    expect(checkE5(parseDiff(goodFix), allowed)).toMatchObject({ id: "E-5", pass: true });
  });

  it("rejects an unrelated file", () => {
    const diff = goodFix + modify("src/cart.ts", ["a"], ["b"]);
    const c = checkE5(parseDiff(diff), allowed);
    expect(c.pass).toBe(false);
    expect(c.evidence).toContain("src/cart.ts");
  });

  it("does not let the fix widen its own scope", () => {
    const widened = allowedFiles(autopsyFiles(AUTOPSY, TEST), () => IDS_TEST_SOURCE, (f) => f === "src/ids.ts" || f === "src/cart.ts");
    expect(widened.has("src/cart.ts")).toBe(false);
  });

  it("rejects a file written outside the project directory (live unseeded-random run wrote src/ids.ts at the repo root)", () => {
    const c = checkE5(parseDiff(goodFix), allowed, ["src/ids.ts"]);
    expect(c.pass).toBe(false);
    expect(c.evidence).toBe("touched files outside the project directory: src/ids.ts");
  });

  it("lists repository changes outside the project directory", async () => {
    const repo = mkdtempSync(path.join(tmpdir(), "poltergeist-e5-"));
    try {
      await git(repo, ["init", "-q"]);
      mkdirSync(path.join(repo, "demo", "src"), { recursive: true });
      mkdirSync(path.join(repo, "src"));
      writeFileSync(path.join(repo, "demo", "src", "ids.ts"), "x");
      writeFileSync(path.join(repo, "src", "ids.ts"), "x");
      expect(await changesOutside(repo, "demo")).toEqual(["src/ids.ts"]);
      expect(await changesOutside(repo, "")).toEqual([]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("E-6: pinning", () => {
  it("requires every seed value that matters", () => {
    const pins = requiredPins({ seed: 7, randomSeed: 55988, shuffleOrder: true });
    expect(pins.map((p) => p.label)).toEqual(["random seed 55988", "seed 7"]);
    expect(pins[0]!.found("seedRandom(55988)")).toBe(true);
    expect(pins[0]!.found("seedRandom(1)")).toBe(false);
  });

  it("asks for a fixed clock when the vector shifts time, and nothing for zero seeds", () => {
    const [clock] = requiredPins({ seed: 0, randomSeed: 0, clockOffsetMs: 3_600_000 });
    expect(clock!.found('vi.setSystemTime(new Date("2026-01-01T23:30:00"))')).toBe(true);
    expect(clock!.found("nextSlot(new Date())")).toBe(false);
    expect(requiredPins({ seed: 0, randomSeed: 0 })).toEqual([]);
  });
});

describe("kiro-cli", () => {
  it("builds the headless command line", () => {
    expect(kiroArgs("fix it")).toEqual(["chat", "--no-interactive", "--agent", "exorcist", "--trust-tools=fs_read,fs_write,execute_bash", "fix it"]);
  });

  it("prefers KIRO_CLI, then PATH, then the Windows default", () => {
    const has = (...files: string[]) => (f: string) => files.includes(f);
    expect(findKiroCli({ KIRO_CLI: "C:\\k\\kiro-cli.exe" }, "win32", has("C:\\k\\kiro-cli.exe"))).toBe("C:\\k\\kiro-cli.exe");
    expect(findKiroCli({ PATH: "C:\\a;C:\\b" }, "win32", has("C:\\b\\kiro-cli.exe"))).toBe("C:\\b\\kiro-cli.exe");
    expect(findKiroCli({ LOCALAPPDATA: "C:\\L" }, "win32", has("C:\\L\\Kiro-Cli\\kiro-cli.exe"))).toBe("C:\\L\\Kiro-Cli\\kiro-cli.exe");
    expect(findKiroCli({ PATH: "/usr/bin:/opt/bin" }, "linux", has("/opt/bin/kiro-cli"))).toBe("/opt/bin/kiro-cli");
  });

  it("explains how to fix a missing binary", () => {
    expect(() => findKiroCli({}, "linux", () => false)).toThrow(/KIRO_CLI/);
    expect(() => findKiroCli({ KIRO_CLI: "/nope" }, "linux", () => false)).toThrow(/does not exist/);
  });

  const possession = { target: { root: "demo", file: TEST, name: "n", fullName: "gives 20 bookings unique ids" } } as Possession;
  const base = { possession, possessionJson: '{"seed":1}', autopsy: "# Autopsy", projectDir: "/tmp/wt/demo", verifyCommand: "npx poltergeist verify x" };

  it("puts the evidence in the prompt, and the rejection on a revision", () => {
    const first = buildPrompt(base);
    expect(first).toContain('{"seed":1}');
    expect(first).toContain("# Autopsy");
    expect(first).not.toContain("rejected");
    expect(first).toContain("without a byte order mark");
    const rejected: CheckResult[] = [{ id: "E-4", pass: false, evidence: "skip/only added" }];
    expect(buildPrompt({ ...base, rejected })).toContain("- E-4: skip/only added");
  });
});

describe("rendering and dry run", () => {
  const checks: CheckResult[] = [
    { id: "E-1", pass: true, evidence: "seed fails 30 of 30" },
    { id: "E-4", pass: false, evidence: "skip/only added" },
  ];

  it("prints the canon table and a verdict", () => {
    const table = renderChecks(checks, { color: false });
    expect(table).toContain("✓ pass");
    expect(table).toContain("✗ FAIL");
    expect(table).toContain("skip/only added");
    expect(renderVerdict(false, [checks[1]!], { color: false })).toBe("☠ NOT EXORCISED: E-4 failed");
    expect(renderVerdict(true, [], { color: false })).toContain("EXORCISED");
  });

  const dir = mkdtempSync(path.join(tmpdir(), "poltergeist-test-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("replays a stored exorcism and complains when none exists", () => {
    expect(() => replayExorcism(dir)).toThrow(/exorcism\.json not found/);
    const record: ExorcismRecord = {
      version: 1, possession: "s", branch: "exorcist/s", revisions: 1, checks, before: { failures: 30, runs: 30 },
      after: { failures: 0, runs: 30 }, durationMs: 1, patch: "exorcism.patch", createdAt: "2026-01-01T00:00:00Z",
    };
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "exorcism.json"), JSON.stringify(record));
    expect(() => replayExorcism(dir)).toThrow(/exorcism\.patch not found/);
    writeFileSync(path.join(dir, "exorcism.patch"), goodFix);
    expect(replayExorcism(dir).record.branch).toBe("exorcist/s");
  });
});
