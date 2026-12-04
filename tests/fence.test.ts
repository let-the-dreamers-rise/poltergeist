import { describe, expect, it } from "vitest";
import { fenceCommand } from "../src/hooks/command.js";
import { changeOf, fenceProblems } from "../src/hooks/fence.js";

const none = () => undefined;
const replace = (path: string, old_str: string, new_str: string) => ({ tool_name: "fs_write", tool_input: { command: "str_replace", path, old_str, new_str } });

describe("weakening fence", () => {
  it("allows a fix that keeps the assertion", () => {
    const call = replace("tests/a.test.ts", "  expect(x).toBe(1);", "  await load();\n  expect(x).toBe(1);");
    expect(fenceProblems(call, none)).toEqual([]);
  });

  it("denies a removed or loosened assertion", () => {
    expect(fenceProblems(replace("tests/a.test.ts", "expect(x).toBe(1);", ""), none)).toHaveLength(1);
    expect(fenceProblems(replace("tests/a.test.ts", "expect(x).toBe(1);", "expect(x).toBeTruthy();"), none)).toHaveLength(1);
  });

  it("denies an added skip, retry or longer timeout", () => {
    expect(fenceProblems(replace("tests/a.test.ts", "it(\"a\", () => {", "it.skip(\"a\", () => {"), none)).toHaveLength(1);
    expect(fenceProblems(replace("vitest.config.ts", "test: {}", "test: { retry: 3 }"), none)).toHaveLength(1);
    expect(fenceProblems(replace("vitest.config.ts", "testTimeout: 1000", "testTimeout: 9000"), none)).toHaveLength(1);
  });

  it("leaves source files alone", () => {
    expect(fenceProblems(replace("src/cart.ts", "expect(x).toBe(1);", ""), none)).toEqual([]);
  });

  it("compares a whole-file write with the file on disk", () => {
    const disk = "it(\"a\", () => {\n  expect(x).toBe(1);\n  expect(y).toBe(2);\n});\n";
    const call = { tool_input: { command: "create", path: "tests/a.test.ts", file_text: "it(\"a\", () => {\n  expect(x).toBe(1);\n});\n" } };
    expect(fenceProblems(call, () => disk)).toHaveLength(1);
    expect(fenceProblems({ tool_input: { ...call.tool_input, file_text: disk + "// more\n" } }, () => disk)).toEqual([]);
  });

  it("reads appended text and ignores calls it cannot read", () => {
    expect(changeOf({ path: "tests/a.test.ts", new_str: "it.skip(\"b\", () => {});" }, none)?.added).toEqual(["it.skip(\"b\", () => {});"]);
    expect(changeOf({ command: "view" }, none)).toBeUndefined();
    expect(fenceProblems({}, none)).toEqual([]);
  });
});

describe("fence command", () => {
  const bad = JSON.stringify(replace("tests/a.test.ts", "expect(x).toBe(1);", ""));
  const run = (env: NodeJS.ProcessEnv, body: string) => fenceCommand([], env, async () => body);

  it("denies with exit 2 during an exorcist run", async () => {
    expect(await run({ POLTERGEIST_EXORCISM: "1" }, bad)).toBe(2);
  });

  it("does nothing outside an exorcist run", async () => {
    expect(await run({}, bad)).toBe(0);
  });

  it("allows the call when stdin is not JSON", async () => {
    expect(await run({ POLTERGEIST_EXORCISM: "1" }, "not json")).toBe(0);
  });
});