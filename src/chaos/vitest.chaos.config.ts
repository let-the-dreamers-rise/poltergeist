// Wraps the target project's Vitest config: injects the chaos setup file and the
// seeded shuffle. Driven by POLTERGEIST_CHAOS and POLTERGEIST_BASE_CONFIG.
import { fileURLToPath } from "node:url";
import { loadConfigFromFile, mergeConfig } from "vite";
import { defineConfig } from "vitest/config";
import { BASE_CONFIG_ENV, CHAOS_ENV, parseVector } from "./types.js";

const vector = parseVector(process.env[CHAOS_ENV]);
const basePath = process.env[BASE_CONFIG_ENV];
const base: Record<string, any> = basePath
  ? ((await loadConfigFromFile({ command: "serve", mode: "test" }, basePath))?.config ?? {})
  : {};

const chaos: Record<string, any> = vector
  ? {
      test: {
        setupFiles: [fileURLToPath(new URL("./setup.ts", import.meta.url))],
        sequence: vector.shuffleOrder ? { shuffle: true, seed: vector.seed } : { shuffle: false },
      },
    }
  : {};

export default defineConfig(mergeConfig(base, chaos) as any);


