# Acceptance numbers

Measured on 2026-12-04 on the development laptop (Windows, Node 22.17, 16 logical CPUs, other apps running), on `haunted-demo` with the code in this commit. Reproduce with `npm run acceptance` (steps: `scan`, `possess`, `exorcisms`, `controls`).

## Summary

| Measure | Result |
|---|---|
| Flakes flagged by `poltergeist scan` (30 runs, seed 1) | **6 of 6** planted flakes flagged HAUNTED; 0 of 7 stable tests flagged |
| Possess reproduction rate | **30/30** for each of the 6 flakes (canon E-1 needs 29/30) |
| Possess time per flake | 6.5 s to 12.2 s, 9.4 s on average (table below) |
| Exorcisms recorded | **3** real Kiro exorcisms (order dependence, time of day, timer race), each accepted on the first revision with all six seals (E-1..E-6) passing |
| Controls false-positive rate | **0 of 200** chaos runs of `tests/controls.test.ts` failed (n = 200 runs, 1,000 test executions, 0 failures). 0.0%; with 0 of 200 the 95% upper bound is 1.5% (rule of three) |
| `npx poltergeist demo` | **32.0 s** in this checkout, **38.9 s** on the first run of a fresh copy (budget: 60 s; it took 190 s before this step) |
| `npm test` | 127 tests in 12 files, all green, 136 s (793 s before this step) |

## Scan (30 runs)

| Flake | Test | Failed runs |
|---|---|---|
| order dependence | `catalog prices a vip seat` | 17/30 |
| shared-state leak | `shared cart starts empty` | 13/30 |
| time of day | `offers a valid next slot` | 10/30 |
| network latency | `reads seat availability` | 8/30 |
| timer race | `captures payment before sending the receipt` | 5/30 |
| unseeded random | `gives 20 bookings unique ids` | 2/30 |
| 7 stable tests (5 controls, `catalog loads the catalog`, `shared cart adds a seat`) | | 0/30 each |

The scan took 37.0 s.

## Possess, per flake

| Flake | Reproduction (possession seed) | Time | Probes |
|---|---|---|---|
| order dependence | 30/30 | 12.2 s | 9 |
| shared-state leak | 30/30 | 8.7 s | 10 |
| network latency | 30/30 | 9.5 s | 16 |
| time of day | 30/30 | 8.4 s | 7 |
| timer race | 30/30 | 6.5 s | 6 |
| unseeded random | 30/30 | 10.9 s | 22 |

The time covers the fast-check search, the shrink and the 30 confirmation runs. An earlier measurement on the same code before the probe-priority fix (BUILD-LOG, step 5) gave 26.7 s to 93.1 s, with timer race at 29/30.

## Exorcisms recorded

| Ghost | Revisions | Wall time | Seals |
|---|---|---|---|
| order dependence | 1 | 479 s | E-1..E-6 pass |
| time of day | 1 | 432 s | E-1..E-6 pass |
| timer race | 1 | 419 s | E-1..E-6 pass |

Records and patches: `report/demo-data/possessions/*/exorcism.json`, full logs: `docs/runs/`. Shared-state leak, network latency and unseeded random are possessed but not yet exorcised.

## Controls false-positive rate

`tests/controls.test.ts` (5 stable tests) ran under 200 random chaos vectors (`randomVector(2024, i)`, the scan's own generator: seeded `Math.random`, shuffle, clock offsets, timer jitter, fetch latency). n = 200 runs, 1,000 test executions, 0 failed. Took 35.8 s.

## `poltergeist demo` timing

| Where | Command | Time |
|---|---|---|
| this checkout | `npx poltergeist demo` | 32.0 s (41.4 s on a later run while other work loaded the machine) |
| this checkout | `node bin/poltergeist.mjs demo` | 28.6 s |
| fresh copy (no `node_modules`, no `.poltergeist`), after `npm install` | `npx poltergeist demo` | 38.9 s |

About 8 s of the `npx` time is npx itself locating the local bin on this machine.
