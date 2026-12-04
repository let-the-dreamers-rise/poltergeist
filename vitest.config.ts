import { defineConfig } from "vitest/config";

// The tool's own tests only. The haunted demo has its own config.
export default defineConfig({
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts"], testTimeout: 120_000 },
});

