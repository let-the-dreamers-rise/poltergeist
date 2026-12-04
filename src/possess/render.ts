import type { ChaosVector } from "../chaos/index.js";
import { C, fg, type Style } from "../scan/render.js";
import type { Confirmation } from "./probe.js";
import type { Possession } from "./types.js";

const fmt = (v: unknown) => JSON.stringify(v);

/** Describes how `next` differs from `prev`: dropped fields and changed values. */
export function diffVectors(prev: ChaosVector, next: ChaosVector): string[] {
  const out: string[] = [];
  for (const key of Object.keys(prev) as Array<keyof ChaosVector>) {
    if (next[key] === undefined) out.push(`drop ${key}`);
    else if (fmt(prev[key]) !== fmt(next[key])) out.push(`${key} ${fmt(prev[key])} → ${fmt(next[key])}`);
  }
  return out;
}

const compact = (v: ChaosVector) => Object.entries(v).map(([k, val]) => `${k}=${fmt(val)}`).join(" ");

export function renderHeader(verb: "possess" | "replay" | "verify" | "exorcise", fullName: string, root: string, style: Style): string {
  const title = ` POLTERGEIST · ${verb} ${fullName} · ${root} `;
  return [
    fg(style, C.candle, `┌${"─".repeat(title.length)}┐`),
    fg(style, C.candle, `│${title}│`, true),
    fg(style, C.candle, `└${"─".repeat(title.length)}┘`),
  ].join("\n");
}

export function renderStep(kind: "found" | "shrunk", vector: ChaosVector, prev: ChaosVector | undefined, probes: number, style: Style): string {
  const label = kind === "found" ? "✗ found  " : "↓ shrunk ";
  const detail = kind === "found" || !prev ? compact(vector) : diffVectors(prev, vector).join(", ") || "same vector";
  return `  ${fg(style, kind === "found" ? C.haunt : C.candle, label, true)} ${fg(style, C.mute, `probe ${String(probes).padStart(2)}`)}  ${fg(style, C.text, detail)}`;
}

/** A flicker strip from one boolean per run (true: the test failed). */
export function strip(cells: boolean[], style: Style): string {
  return cells.map((failed) => (failed ? fg(style, C.haunt, "☠", true) : fg(style, C.dim, "█"))).join("");
}

const ratio = (cells: boolean[]) => `${cells.filter(Boolean).length} in ${cells.length}`.padEnd(8);

export function renderStrips(before: boolean[], after: boolean[], style: Style): string {
  return [
    `${fg(style, C.mute, "before")}  ${strip(before, style)}  ${fg(style, C.candle, ratio(before), true)} ${fg(style, C.mute, "random chaos: the ghost")}`,
    `${fg(style, C.mute, "after ")}  ${strip(after, style)}  ${fg(style, C.haunt, ratio(after), true)} ${fg(style, C.mute, "possession seed: the bug")}`,
  ].join("\n");
}

export function renderVerdict(c: Confirmation, meetsE1: boolean, style: Style): string {
  return meetsE1
    ? fg(style, C.haunt, `✗ POSSESSED: the seed fails ${c.failures} of ${c.runs} runs (E-1 met)`, true)
    : fg(style, C.candle, `⚠ NOT POSSESSED: the best seed fails only ${c.failures} of ${c.runs} runs (E-1 needs 29)`, true);
}

export function renderPossession(p: Possession, style: Style): string {
  return fg(style, C.text, `possession seed  ${compact(p.vector)}`);
}
