import type { ChaosVector } from "../chaos/index.js";

/** FNV-1a over the vector's JSON, so equal vectors always get the same id and sigil. */
export function seedHash(vector: ChaosVector): number {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(vector)) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export const seedId = (vector: ChaosVector): string => `PS-${seedHash(vector).toString(16).toUpperCase().padStart(8, "0")}`;

/** xorshift32, seeded from the hash. */
function rng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

const GLYPHS = ["✗", "✓", "·", "=", "≠", "0", "1", "░", "▒", "⟳", "●"];

/**
 * A sigil drawn from the seed: a ring, six to ten chords between points on it, and a glyph on each
 * point. Same seed, same sigil. Returns an inline SVG sized by CSS.
 */
export function sigilSvg(vector: ChaosVector): string {
  const rand = rng(seedHash(vector));
  const n = 6 + Math.floor(rand() * 5);
  const point = (i: number, r: number) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] as const;
  };
  const chords: string[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 2 + Math.floor(rand() * (n - 3))) % n;
    const [x1, y1] = point(i, 34);
    const [x2, y2] = point(j, 34);
    chords.push(`M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`);
  }
  const marks = Array.from({ length: n }, (_, i) => {
    const [x, y] = point(i, 43);
    const glyph = GLYPHS[Math.floor(rand() * GLYPHS.length)]!;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central">${glyph}</text>`;
  });
  const core = GLYPHS[Math.floor(rand() * GLYPHS.length)]!;
  return `<svg class="sigil" viewBox="0 0 100 100" role="img" aria-label="Sigil generated from seed ${seedId(vector)}">`
    + `<circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width=".6"/>`
    + `<circle cx="50" cy="50" r="28" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width=".4" stroke-dasharray="1 2"/>`
    + `<path d="${chords.join("")}" fill="none" stroke="currentColor" stroke-opacity=".9" stroke-width="1" stroke-linejoin="round"/>`
    + `<g fill="currentColor" font-size="8" font-family="Geist Mono, monospace">${marks.join("")}</g>`
    + `<text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-size="12" fill="currentColor" font-family="Geist Mono, monospace">${core}</text>`
    + `</svg>`;
}
