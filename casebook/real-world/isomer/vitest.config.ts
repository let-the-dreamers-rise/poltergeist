import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Mirrors the "node" project of apps/studio/vitest.config.ts upstream: globals on, no retries.
// date-fns 4.1.0 and zod 4.1.12 are pre-bundled into vendor/ (see README.md): loading their
// thousands of files took over 20 s per run on Windows, too slow for hundreds of chaos runs.
export default defineConfig({
  resolve: {
    alias: {
      "date-fns": fileURLToPath(new URL("./vendor/date-fns.mjs", import.meta.url)),
      zod: fileURLToPath(new URL("./vendor/zod.mjs", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    globals: true,
    retry: 0,
  },
})
