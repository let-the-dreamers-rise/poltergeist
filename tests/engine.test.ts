import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { closePool, ENGINE_ENV, runUnderChaos, type ChaosRun, type ChaosVector } from "../src/chaos/index.js";

const root = "haunted-demo";
const summary = (r: ChaosRun) => r.tests.map((t) => `${t.file}|${t.name}|${t.status}`).sort();

/** Runs once in the warm engine pool and once in a fresh Vitest process. */
async function both(file: string, vector: ChaosVector): Promise<[ChaosRun, ChaosRun]> {
  const engine = await runUnderChaos(file, undefined, vector, { root });
  process.env[ENGINE_ENV] = "process";
  try {
    return [engine, await runUnderChaos(file, undefined, vector, { root })];
  } finally {
    delete process.env[ENGINE_ENV];
  }
}

afterAll(() => closePool());

describe("the warm engine", () => {
  it("gives the same outcomes and test names as a fresh Vitest process", async () => {
    const cases: Array<[string, ChaosVector, string]> = [
      ["tests/order-dependence.test.ts", { seed: 3, shuffleOrder: true }, "failed"],
      ["tests/order-dependence.test.ts", { seed: 1, shuffleOrder: true }, "passed"],
      ["tests/unseeded-random.test.ts", { seed: 1, randomSeed: 14 }, "failed"],
    ];
    for (const [file, vector, expected] of cases) {
      const [engine, fresh] = await both(file, vector);
      expect(summary(engine)).toEqual(summary(fresh));
      expect(engine.tests.some((t) => t.status === expected)).toBe(true);
    }
    const [engine] = await both("tests/order-dependence.test.ts", { seed: 3, shuffleOrder: true });
    expect(engine.tests.map((t) => t.name).sort()).toEqual(["catalog loads the catalog", "catalog prices a vip seat"]);
    expect(engine.tests.find((t) => t.status === "failed")?.message).toMatch(/catalog not loaded/);
  });

  it("reports only the file it ran, even after a full-suite run on the same instance", async () => {
    await runUnderChaos(undefined, undefined, { seed: 2 }, { root });
    const one = await runUnderChaos("tests/time-of-day.test.ts", undefined, { seed: 2 }, { root });
    expect(one.tests.map((t) => t.file)).toEqual(["tests/time-of-day.test.ts"]);
  });

  it("sees edits made on disk between runs", async () => {
    mkdirSync(".poltergeist", { recursive: true });
    const project = mkdtempSync(path.join(".poltergeist", "engine-"));
    try {
      mkdirSync(path.join(project, "tests"));
      const value = (n: number) => writeFileSync(path.join(project, "value.ts"), `export const value = ${n};\n`);
      writeFileSync(path.join(project, "tests", "v.test.ts"),
        `import { expect, it } from "vitest";\nimport { value } from "../value";\nit("value is 2", () => { expect(value).toBe(2); });\n`);
      const status = async () => (await runUnderChaos("tests/v.test.ts", undefined, { seed: 1 }, { root: project })).tests[0]?.status;
      value(1);
      expect(await status()).toBe("failed");
      value(2);
      expect(await status()).toBe("passed");
      value(1);
      expect(await status()).toBe("failed");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});
