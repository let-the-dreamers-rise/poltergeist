import { defineConfig } from "vitest/config";

// The tool's own tests only. The haunted demo has its own config.
// Files run one at a time: several of them start dozens of nested Vitest processes, and overlapping them causes timeouts.
export default defineConfig({
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts"], testTimeout: 120_000, fileParallelism: false },
});

