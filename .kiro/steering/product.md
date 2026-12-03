# Product: POLTERGEIST, the exorcist for flaky tests
Every team has tests that fail at random ("passed on retry"). Today's tools only detect and quarantine them. POLTERGEIST captures the ghost and fixes it.
1. Possess. Rerun the suspect test under full control of every source of nondeterminism: Math.random, Date and timers, test order, timer and microtask timing jitter, and fetch latency. A fast-check search over that "chaos vector" finds the possession seed, then shrinks it to the minimal set of perturbations that makes the test fail 100% of the time.
2. Autopsy. A timeline of the race: which perturbation, at which line, broke which assertion.
3. Exorcise. A Kiro agent, running headless, gets the seed, the autopsy and the code, writes the fix, and must pass at least 500 seeded runs plus the original suite. Only then is a fix PR produced, with the possession seed committed as a permanent regression test.
Users: every JS/TS team running Vitest or Jest in CI.
Judges' one line: "It turns a 1-in-30 ghost into a 30-in-30 bug, then proves it's gone."
