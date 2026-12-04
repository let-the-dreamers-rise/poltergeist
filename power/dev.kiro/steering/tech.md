# Tech
- A Node/TypeScript CLI (`npx poltergeist <test-file> [-t name]`), plus a Vitest plugin and setup file that install the chaos controls: seeded Math.random; a fake clock with offset (time-of-day, DST, month-end); seeded test-order shuffle; timer and setImmediate jitter; microtask reordering through fast-check's scheduler where the code can be wrapped; fetch latency injection.
- Search: fast-check property "the test passes under chaos(seed)". On failure, shrink the chaos vector and emit possession.json.
- Exorcist: shells out to `kiro-cli chat --no-interactive --agent exorcist` in a git worktree, then verify.ts runs E-1..E-6, with up to 4 revisions.
- Report: a static haunted HTML report (the flicker strip of runs, the possession seed, the race timeline, before and after).
- Demo repo: haunted-demo/ with 6 real-world flake patterns (order dependence, time-of-day, unseeded random, timer race, shared-state leak, network latency), plus one reproduced real open-source flaky issue.
