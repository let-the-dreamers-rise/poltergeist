import path from "node:path";
import { describe, expect, it } from "vitest";
import { captureError, commandLine, displayPath, hasAnsi, normalizeNewlines, promptLine, transcript } from "../scripts/record/terminal.js";

describe("record terminal helpers", () => {
  it("formats the prompt line in the CLI's grey", () => {
    expect(promptLine("npx poltergeist scan --runs 30")).toBe("\x1b[38;5;244m$\x1b[0m npx poltergeist scan --runs 30");
  });

  it("quotes arguments with spaces", () => {
    expect(commandLine(["possess", "-t", "prices a vip seat"])).toBe('npx poltergeist possess -t "prices a vip seat"');
  });

  it("normalises CRLF to LF and leaves lone LF alone", () => {
    expect(normalizeNewlines("a\r\nb\nc\r\n")).toBe("a\nb\nc\n");
  });

  it("detects ANSI escapes", () => {
    expect(hasAnsi("\x1b[38;5;214mhaunted\x1b[0m")).toBe(true);
    expect(hasAnsi("plain text")).toBe(false);
  });

  it("builds the transcript: prompt, blank line, output", () => {
    expect(transcript("npx poltergeist scan", "\x1b[1mok\x1b[0m\r\n")).toBe("\x1b[38;5;244m$\x1b[0m npx poltergeist scan\n\n\x1b[1mok\x1b[0m\n");
  });

  it("shortens temp paths to /tmp/ and keeps others", () => {
    const tmp = path.resolve("some-tmp");
    expect(displayPath(path.join(tmp, "poltergeist-wt-ab12", "tree", "haunted-demo"), tmp)).toBe("/tmp/poltergeist-wt-ab12/tree/haunted-demo");
    const elsewhere = path.resolve("elsewhere", "haunted-demo");
    expect(displayPath(elsewhere, tmp)).toBe(elsewhere);
    expect(displayPath(tmp, tmp)).toBe(tmp);
  });

  it("reports nonzero exits and colourless output with the last lines", () => {
    expect(captureError("npx poltergeist scan", 0, "\x1b[1mok\x1b[0m")).toBeUndefined();
    const failed = captureError("npx poltergeist verify x", 1, "\x1b[1m" + Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\r\n"));
    expect(failed).toContain("npx poltergeist verify x exited with code 1");
    expect(failed).toContain("line 29");
    expect(failed).not.toContain("line 9\n");
    expect(captureError("npx poltergeist scan", 0, "no colour")).toContain("printed no ANSI colour escapes");
  });
});
