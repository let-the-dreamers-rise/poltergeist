import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Random test and file order on every run, like many real CI setups.
    sequence: { shuffle: true },
  },
});