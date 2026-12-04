import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true, recursive: true })
    .filter((d) => d.isFile() && /\.(ts|js|mjs|css)$/.test(d.name))
    .map((d) => path.join(d.parentPath, d.name));
}

/** UTF-8 glyphs such as ✓ ☠ → that were decoded as Windows-1252 and saved again, e.g. "☠" saved as "â˜ ". */
const DOUBLE_ENCODED = /[ÂÃâ][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u2122]/;

describe("source encoding", () => {
  it("has no double-encoded UTF-8 in src/ (the 'ghost too strong' line once printed \"â˜ \")", () => {
    const bad = sources("src").filter((f) => DOUBLE_ENCODED.test(readFileSync(f, "utf8")));
    expect(bad.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it("detects the mangled skull", () => {
    const mangled = Buffer.from([0xc3, 0xa2, 0xcb, 0x9c, 0xc2, 0xa0]).toString("utf8");
    expect(DOUBLE_ENCODED.test(mangled)).toBe(true);
    expect(DOUBLE_ENCODED.test("☠ ✓ ✗ → · ─ é")).toBe(false);
  });
});
