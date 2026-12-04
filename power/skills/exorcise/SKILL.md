---
name: exorcise
description: Find, reproduce and fix a flaky Vitest test with POLTERGEIST. Use when a test fails at random, "passes on retry", or the user asks to exorcise, de-flake or reproduce a flaky test.
---

# Exorcise a flaky test

Run these from the project root. Each step prints its own evidence.

## 1. Scan

```
npx -y github:let-the-dreamers-rise/poltergeist scan --root . --runs 30
```

Lists every test with its failure rate and a strip of 30 runs. A test that fails sometimes is HAUNTED. Writes `.poltergeist/scan.json`.

## 2. Possess

```
npx -y github:let-the-dreamers-rise/poltergeist possess --root . --from-scan
```

Searches the chaos vector and shrinks it to a possession seed. Writes `.poltergeist/possessions/<slug>/possession.json` and `autopsy.md`. Continue only if it says E-1 is met (the seed fails at least 29 of 30 runs). Replay it with `npx -y github:let-the-dreamers-rise/poltergeist replay <possession.json>`.

## 3. Exorcise

```
npx -y github:let-the-dreamers-rise/poltergeist exorcise .poltergeist/possessions/<slug>
```

Needs `kiro-cli` on PATH (or `KIRO_CLI`). Creates a git worktree, runs `kiro-cli chat --no-interactive --agent exorcist` there, and verifies the fix against the canon after each attempt (up to 4 revisions). On success it writes `exorcism.patch` and `exorcism.json` and leaves the fix on a branch.

`npx -y github:let-the-dreamers-rise/poltergeist exorcise <dir> --dry-run` replays a stored exorcism without calling Kiro.

## 4. Report

```
npx -y github:let-the-dreamers-rise/poltergeist report
```

Writes `report/index.html`, one self-contained page.

## Rules when you are the exorcist

Read the possession and the autopsy first. Fix the root cause in the files the autopsy names. Never delete or loosen an assertion, add a skip or a retry, or lengthen a timeout. Add `<test>.possessed.test.ts` that pins the possession seed and runs in under 2 seconds. The full canon is in the steering file `exorcism-canon.md`.