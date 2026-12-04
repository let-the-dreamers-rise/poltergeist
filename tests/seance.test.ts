import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { reportCommand } from "../src/report/command.js";
import { demoOptions, loadReportData } from "../src/report/data.js";
import { buildSeance, seanceData } from "../src/report/seance.js";

const data = loadReportData(demoOptions());
const page = buildSeance(data);

describe("the 3D séance page", () => {
  it("embeds the real headline numbers from the demo scan", () => {
    expect(seanceData(data).counts).toEqual(["5/30", "30/30", "0/500"]);
    const json = /data-seance="([^"]+)"/.exec(page)?.[1]?.replace(/&quot;/g, '"');
    expect(JSON.parse(json ?? "{}").counts).toEqual(["5/30", "30/30", "0/500"]);
  });

  it("has the canvas, three state buttons, and text marked so the gate can keep it off the figure", () => {
    expect(page).toContain('<canvas id="seance" role="img" aria-label="Animated ghost made of test results, in 3D"');
    expect((page.match(/<button type="button" data-state="\d"/g) ?? []).length).toBe(3);
    expect((page.match(/ data-text[ >]/g) ?? []).length).toBe(3);
    expect(page).toContain('id="stage"');
    for (const tag of ["<header", "<main", "<nav"]) expect(page).toContain(tag);
  });

  it("is self-contained: inline fonts and script, a no-network policy, no external URLs", () => {
    expect(page).toContain("data:font/woff2;base64,");
    expect(page).toContain("default-src 'none'");
    expect(page).toContain('getContext("webgl2"');
    expect(page).toContain('getContext("2d")');
    expect(page).not.toMatch(/(src|href)="https?:/);
    expect(page).not.toMatch(/url\(\s*["']?https?:/);
  });

  it("escapes the test name", () => {
    const evil = structuredClone(data);
    evil.entries.forEach((e) => { e.possession.target.fullName = "<img src=x onerror=alert(1)>"; });
    expect(buildSeance(evil)).not.toContain("<img src=x");
  });

  it("is written next to the landing page by report --site", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "seance-"));
    try {
      expect(await reportCommand(["--site", "--out", path.join(dir, "index.html")])).toBe(0);
      expect(readFileSync(path.join(dir, "index.html"), "utf8")).toContain('href="seance.html"');
      expect(existsSync(path.join(dir, "seance.html"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
