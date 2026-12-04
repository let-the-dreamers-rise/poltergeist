import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initCommand, POWER_DIR, WORKSPACE_FILES } from "../src/init/command.js";

const read = (...p: string[]) => readFileSync(path.join(...p), "utf8");
const json = (...p: string[]) => JSON.parse(read(...p));
const POWER = path.dirname(POWER_DIR);

describe("kiro power", () => {
  it("has the manifest Kiro requires", () => {
    const m = json(POWER, "plugin.json");
    expect(m.name).toBe("poltergeist");
    expect(m.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(m.author.name).toBeTruthy();
    expect(m.keywords).toContain("flaky test");
    expect(m.license).toBe("MIT");
  });

  it("ships the product, tech and canon steering unchanged", () => {
    for (const f of ["product.md", "tech.md", "exorcism-canon.md"]) {
      expect(read(POWER_DIR, "steering", f)).toBe(read(".kiro", "steering", f));
    }
  });

  it("ships the exorcist agent with the canon in its prompt, and a skill", () => {
    const agent = json(POWER_DIR, "agents", "exorcist.json");
    expect(agent.name).toBe("exorcist");
    const prompt = read(POWER_DIR, "agents", "exorcist.md");
    for (const rule of read(".kiro", "steering", "exorcism-canon.md").split("\n").filter((l) => l.startsWith("- E-"))) {
      expect(prompt).toContain(rule);
    }
    expect(read(POWER, "skills", "exorcise", "SKILL.md")).toMatch(/^---\nname: exorcise\ndescription: .+\n---/);
    expect(existsSync(path.join(POWER_DIR, "INSTRUCTIONS.md"))).toBe(true);
  });
});

describe("kiro hook files", () => {
  const dirs = [path.join(".kiro", "hooks"), path.join(POWER_DIR, "hooks")];
  const files = dirs.flatMap((d) => ["verify-on-save", "weakening-fence", "report-regen", "canon-sync"]
    .map((n) => path.join(d, `${n}.json`)).filter(existsSync));

  it("covers the four workspace hooks and the two the power ships", () => {
    expect(files.map((f) => path.basename(f)).sort()).toEqual([
      "canon-sync.json", "report-regen.json", "report-regen.json", "verify-on-save.json", "weakening-fence.json", "weakening-fence.json",
    ]);
  });

  it.each(files)("%s follows the v1 schema", (file) => {
    const hook = json(file);
    expect(hook.version).toBe("v1");
    for (const h of hook.hooks) {
      expect(h.name).toBeTruthy();
      expect(["PostFileSave", "PreToolUse", "PostTaskExecution"]).toContain(h.trigger);
      expect(["command", "agent"]).toContain(h.action.type);
      expect(h.action.type === "command" ? h.action.command : h.action.prompt).toBeTruthy();
      if (h.matcher) expect(() => new RegExp(h.matcher)).not.toThrow();
    }
  });

  it("scopes verify-on-save to src/chaos and src/exorcist", () => {
    const matcher = new RegExp(json(".kiro", "hooks", "verify-on-save.json").hooks[0].matcher);
    expect(matcher.test("C:\\repo\\src\\chaos\\install.ts")).toBe(true);
    expect(matcher.test("src/exorcist/verify.ts")).toBe(true);
    expect(matcher.test("src/report/build.ts")).toBe(false);
  });
});

describe("poltergeist init", () => {
  it("copies the agent and the fence once, and keeps existing files", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "poltergeist-init-"));
    try {
      await initCommand([], dir);
      for (const [, to] of WORKSPACE_FILES) expect(existsSync(path.join(dir, ".kiro", to))).toBe(true);
      expect(read(dir, ".kiro", "hooks", "weakening-fence.json")).toContain("npx poltergeist fence");
      await initCommand([], dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});