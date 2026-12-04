import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderAutopsy } from "./autopsy.js";
import { parseFailure } from "./failure.js";
import { searchPossession, type SearchOptions, type SearchResult } from "./search.js";
import type { Possession } from "./types.js";

export const POSSESSIONS_DIR = path.join(".poltergeist", "possessions");

/** `tests/order-dependence.test.ts` + `catalog prices a vip seat` -> `order-dependence--catalog-prices-a-vip-seat`. */
export function slugify(file: string, fullName: string): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const base = path.posix.basename(file).replace(/\.(test|spec)\.[cm]?[jt]sx?$/, "");
  return `${clean(base)}--${clean(fullName)}`.slice(0, 80).replace(/-+$/, "");
}

export function replayCommand(possessionPath: string): string {
  return `npx poltergeist replay ${possessionPath.split(path.sep).join("/")}`;
}

export function buildPossession(result: SearchResult, search: SearchOptions, possessionPath: string): Possession {
  const { target } = search;
  const { confirmation } = result;
  return {
    version: 1,
    target: { ...target, fullName: result.fullName },
    vector: result.vector,
    createdAt: result.createdAt,
    failure: parseFailure(confirmation.message, target.root),
    reproduction: { failures: confirmation.failures, runs: confirmation.runs, meetsE1: result.meetsE1 },
    search: { fastCheckSeed: result.fastCheckSeed, probes: result.probes, shrinkSteps: result.shrinkSteps },
    replay: replayCommand(possessionPath),
  };
}

export interface Written {
  dir: string;
  possession: string;
  autopsy: string;
}

/** Searches, shrinks and confirms a possession, then writes possession.json and autopsy.md under `outDir/<slug>/`. */
export async function possess(search: SearchOptions, outDir = POSSESSIONS_DIR): Promise<{ possession: Possession; result: SearchResult; written: Written }> {
  const result = await searchPossession(search);
  const dir = path.join(outDir, slugify(search.target.file, result.fullName));
  const possessionPath = path.join(dir, "possession.json");
  const possession = buildPossession(result, search, possessionPath);
  mkdirSync(dir, { recursive: true });
  writeFileSync(possessionPath, JSON.stringify(possession, null, 2) + "\n");
  const autopsy = path.join(dir, "autopsy.md");
  writeFileSync(autopsy, renderAutopsy(possession));
  return { possession, result, written: { dir, possession: possessionPath, autopsy } };
}
