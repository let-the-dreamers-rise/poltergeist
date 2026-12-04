import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAutopsy } from "../src/report/autopsy-view.js";
import { buildReport, buildSite } from "../src/report/build.js";
import { parseReportArgs, reportCommand, resolveSource } from "../src/report/command.js";
import { demoOptions, loadReportData } from "../src/report/data.js";
import { splitDiff } from "../src/report/diffview.js";
import { displayLines } from "../src/report/hero.js";
import { highlightLine } from "../src/report/highlight.js";
import { seedId, sigilSvg } from "../src/report/sigil.js";
import { computeStats } from "../src/report/stats.js";

const data = loadReportData(demoOptions());
const html = buildReport(data);

describe("report built from the bundled fixtures", () => {
  it("contains every chapter and the hero canvas", () => {
    for (const id of ["top", "detect", "possess", "autopsy", "exorcise", "proof", "try"]) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('aria-label="Animated ghost made of test results"');
    expect(html).toContain("<main");
    expect(html).toContain("<footer");
  });

  it("shows the real numbers", () => {
    const s = computeStats(data);
    expect(s.haunted).toBe(6);
    expect(s.possessed).toBe(6);
    expect(s.exorcised).toBe(3);
    expect(s.weakened).toBe(0);
    expect(html).toContain("5/30");
    expect(html).toContain("0/500");
    expect(html).toContain("6/6");
  });

  it("renders one strip per scanned test, one seed card per possession, and six seals per exorcism", () => {
    expect((html.match(/class="scan-row/g) ?? []).length).toBe(data.scan.tests.length);
    expect((html.match(/class="panel seed/g) ?? []).length).toBe(6);
    expect((html.match(/class="seal"/g) ?? []).length).toBe(18);
    expect(html).toContain("Awaiting exorcism.");
  });

  it("shows every command in the form that works from an empty folder", () => {
    expect(html).toContain('data-copy="npx -y github:let-the-dreamers-rise/poltergeist exorcise ');
    expect(html).not.toContain("npx poltergeist");
  });

  it("renders the autopsy timeline with a highlighted code line and a syntax-highlighted diff", () => {
    expect(html).toContain('class="ln hit"');
    expect(html).toContain("tk-k");
    expect(html).toContain('class="dc add"');
    expect(html).toContain('class="dc del"');
  });

  it("is self-contained: inline fonts, a no-network policy, and no external URLs", () => {
    expect(html).toContain("data:font/woff2;base64,");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/(src|href)="https?:/);
    expect(html).not.toMatch(/url\(\s*["']?https?:/);
  });

  it("escapes test names", () => {
    const evil = structuredClone(data);
    evil.scan.tests[0]!.name = `<img src=x onerror=alert(1)>`;
    expect(buildReport(evil)).not.toContain("<img src=x");
  });

  it("builds a report from a scan with no possessions", () => {
    const bare = { ...data, entries: [] };
    const page = buildReport(bare);
    expect(page).toContain("Nothing possessed yet");
    expect(page).toContain('id="proof"');
  });
});

describe("landing page", () => {
  const site = buildSite(data);
  it("has the report's chapters plus Try it and Built with Kiro", () => {
    for (const id of ["detect", "possess", "autopsy", "exorcise", "proof", "try", "kiro"]) expect(site).toContain(`id="${id}"`);
    expect(site).toContain("npx -y github:let-the-dreamers-rise/poltergeist demo");
    expect(site).toContain('data-copy="npx -y github:let-the-dreamers-rise/poltergeist demo"');
    expect(site).not.toContain("npx poltergeist");
    expect((site.match(/class="panel seed/g) ?? []).length).toBe(1);
  });

  it("gives the ghost its own stage, with the three phases as a rite along its foot", () => {
    const hero = site.slice(site.indexOf('<section class="hero"'), site.indexOf("</section>"));
    const copy = hero.indexOf('class="hero-copy"'), stage = hero.indexOf('class="stage"'), stats = hero.indexOf('class="stats"');
    expect(copy).toBeGreaterThan(0);
    expect(stage).toBeGreaterThan(copy);
    expect(stats).toBeGreaterThan(stage);
    const rite = hero.match(/<ol class="rite"[^>]*>(.*?)<\/ol>/)?.[1] ?? "";
    expect(rite.match(/<li/g)).toHaveLength(3);
    expect(rite).toMatch(/haunted<\/span><b>5\/30<\/b>.*possessed<\/span><b>30\/30<\/b>.*exorcised<\/span><b>0\/500<\/b>/);
    expect(hero).toContain("data-ghost-replay");
    expect(hero).toContain('class="bloom" aria-hidden="true"');
  });
});

describe("report units", () => {
  it("reads the autopsy timeline", () => {
    const steps = parseAutopsy("# A\n\n## Timeline\n\n1. **Perturbations active.** \r\n   - a\n   - b\n2. **Test threw.** `x.ts:3` `expect(1)`\n   - boom\n\n## Failure message\n");
    expect(steps).toHaveLength(2);
    expect(steps[0]!.notes).toEqual(["a", "b"]);
    expect(steps[1]).toMatchObject({ title: "Test threw", location: "x.ts:3", code: "expect(1)", notes: ["boom"] });
  });

  it("splits a unified diff into paired rows", () => {
    const [file] = splitDiff("diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1,3 +1,3 @@\n one\n-two\n+TWO\n three\n");
    expect(file).toMatchObject({ path: "a.ts", added: 1, removed: 1 });
    expect(file!.rows.map((r) => r.kind)).toEqual(["hunk", "ctx", "change", "ctx"]);
    expect(file!.rows[2]).toMatchObject({ left: { no: 2, text: "two" }, right: { no: 2, text: "TWO" } });
  });

  it("highlights and escapes", () => {
    expect(highlightLine(`const a = "<b>"; // hi`)).toBe(`<span class="tk-k">const</span> a = <span class="tk-s">&quot;&lt;b&gt;&quot;</span>; <span class="tk-c">// hi</span>`);
  });

  it("gives equal vectors the same seed id and sigil", () => {
    const v = { seed: 0, randomSeed: 5 };
    expect(seedId(v)).toBe(seedId({ ...v }));
    expect(sigilSvg(v)).toBe(sigilSvg({ ...v }));
    expect(seedId(v)).not.toBe(seedId({ seed: 0, randomSeed: 6 }));
  });

  it("breaks names into display lines", () => {
    expect(displayLines("gives 20 bookings unique ids").join("|")).toBe("gives 20|bookings|unique ids");
    expect(displayLines("short")).toEqual(["short"]);
  });

  it("falls back to the demo data only when no scan exists and none was asked for", () => {
    expect(resolveSource(parseReportArgs([]), () => false).fellBack).toBe(true);
    expect(resolveSource(parseReportArgs([]), () => true).fellBack).toBe(false);
    expect(resolveSource(parseReportArgs(["--scan", "x.json"]), () => false).fellBack).toBe(false);
  });

  it("explains a missing scan", () => {
    expect(() => loadReportData({ scanPath: "nope.json", possessionsDir: "nope" })).toThrow(/poltergeist scan/);
  });

  it("writes the file from the command", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "report-"));
    try {
      const out = path.join(dir, "nested", "index.html");
      expect(await reportCommand(["--demo", "--out", out])).toBe(0);
      expect(existsSync(out)).toBe(true);
      expect(readFileSync(out, "utf8")).toContain("<!doctype html>");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
