import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SKIP_DIRS = new Set(["node_modules", ".git", ".poltergeist", "tests", "scripts", "dist", ".vitest"]);
const TEXT = /\.(?:md|txt|json|patch|html|ts|mjs|css|js)$/;
/** A user-profile path of any OS, as a machine would print it. */
const LOCAL_PATH = /[A-Za-z]:[\\/]+Users[\\/]|\/Users\/[^/\s]+\/|\/home\/[^/\s]+\/|AppData[\\/]Local/;

function textFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : textFiles(full);
    return TEXT.test(e.name) && e.name !== "package-lock.json" ? [full] : [];
  });
}

describe("repository hygiene", () => {
  it("ships an MIT license", () => {
    const license = readFileSync("LICENSE", "utf8");
    expect(license).toMatch(/^MIT License/);
    expect(license).toContain("Permission is hereby granted, free of charge");
    expect(JSON.parse(readFileSync("package.json", "utf8")).license).toBe("MIT");
  });

  it("does not ignore .kiro or the files the demo needs", () => {
    const ignore = readFileSync(".gitignore", "utf8").split(/\r?\n/).map((l) => l.trim());
    expect(ignore.filter((l) => /^\/?\.kiro\/?\*?$/.test(l))).toEqual([]);
    expect(existsSync(".kiro/steering/design.md")).toBe(true);
    const inGit = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { encoding: "utf8" }).stdout.trim() === "true";
    if (!inGit) return;
    const ignored = spawnSync("git", ["check-ignore", ".kiro/steering/design.md", ".kiro/specs/poltergeist/tasks.md", "report/demo-data/scan.json"], { encoding: "utf8" });
    expect(ignored.stdout.trim()).toBe("");
  });

  it("keeps machine-specific absolute paths out of docs, records and pages", () => {
    const offenders = [".", "docs", "report", "site", "power", ".kiro", "haunted-demo"]
      .filter((d) => existsSync(d))
      .flatMap((d) => (d === "." ? readdirSync(".").filter((f) => TEXT.test(f)) : textFiles(d)))
      .filter((f) => LOCAL_PATH.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
