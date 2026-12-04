# POLTERGEIST

An exorcist for flaky tests. It does not quarantine a flake. It reproduces it, then fixes it, and proves the fix.

1. **Scan** runs the suite N times under random chaos seeds (Math.random, clock, test order, timer jitter, fetch latency) and lists tests that fail sometimes.
2. **Possess** searches and shrinks that chaos space to a possession seed that makes the test fail at least 29 of 30 runs, and writes `possession.json` and an autopsy.
3. **Exorcise** runs the `exorcist` agent headless in a git worktree. Deterministic code (`poltergeist verify`) accepts or rejects the fix against the canon E-1..E-6.

Ask to "fix the flaky test in `tests/foo.test.ts`" and use the `exorcise` skill. The agent proposes; the verifier decides.

The power brings the `exorcist` agent (`dev.kiro/agents`), the product, tech and canon steering (`dev.kiro/steering`), and two hooks (`dev.kiro/hooks`): the weakening fence, which denies test-weakening writes during an exorcist run, and report regeneration. The CLI is `npx -y github:let-the-dreamers-rise/poltergeist` (the npm name `poltergeist` belongs to another package).