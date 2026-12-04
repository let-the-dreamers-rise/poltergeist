import { describe, expect, it } from "vitest";
import { HarnessError, rerunOnHarnessError } from "../src/chaos/index.js";

// Live network-latency / shared-state-leak exorcisms lost a revision each when one of 500 E-3 runs
// ended with "vitest produced no JSON report (exit 4294967295)" on a loaded machine.
describe("rerunOnHarnessError", () => {
  const flaky = (failures: number, error: () => Error) => {
    let calls = 0;
    const task = async () => {
      calls++;
      if (calls <= failures) throw error();
      return "ran";
    };
    return { task, calls: () => calls };
  };

  it("reruns a Vitest crash or timeout, up to 3 attempts", async () => {
    const t = flaky(2, () => new HarnessError("vitest produced no JSON report"));
    await expect(rerunOnHarnessError(t.task)).resolves.toBe("ran");
    expect(t.calls()).toBe(3);
  });

  it("gives up after 3 attempts and reports the harness error", async () => {
    const t = flaky(5, () => new HarnessError("vitest timed out after 60 s"));
    await expect(rerunOnHarnessError(t.task)).rejects.toThrow("vitest timed out");
    expect(t.calls()).toBe(3);
  });

  it("never reruns any other error", async () => {
    const t = flaky(1, () => new Error('No test named "x"'));
    await expect(rerunOnHarnessError(t.task)).rejects.toThrow("No test named");
    expect(t.calls()).toBe(1);
  });
});
