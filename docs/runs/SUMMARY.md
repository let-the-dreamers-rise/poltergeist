# Real exorcisms: summary

Every number here comes from a real run on this machine: `poltergeist scan` (30 runs), `poltergeist possess`, and `poltergeist exorcise` with the headless Kiro `exorcist` agent in a git worktree. No `--dry-run`, no fixtures. Full terminal output sits next to this file.

| Ghost | Failure rate before (30-run scan) | Possession rate | Revisions | Canon E-1..E-6 | Failure rate after | Agent fix |
|---|---|---|---|---|---|---|
| order dependence: `catalog prices a vip seat` | 17/30 (56.7%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | `priceOf` loads the catalog lazily |
| time of day: `offers a valid next slot` | 10/30 (33.3%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | `(hour + 1) % 24` |
| timer race: `captures payment before sending the receipt` | 5/30 (16.7%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | the receipt is sent only after the capture finishes |
| shared state leak: `shared cart starts empty` | 13/30 (43.3%) | 30/30 | not run | not run | not run | |
| network latency: `reads seat availability` | 8/30 (26.7%) | 30/30 | not run | not run | not run | |
| unseeded random: `gives 20 bookings unique ids` | 2/30 (6.7%) | 30/30 | not run | not run | not run | |

Exorcism wall time was 479 s, 432 s and 419 s. Each fix adds a `<test>.possessed.test.ts` regression test; the three patches are in `report/demo-data/possessions/*/exorcism.patch`.

## Files

- `scan.txt`: the 30-run scan.
- `possess-<slug>.txt`: one per ghost (all six).
- `exorcise-<slug>.txt`: order-dependence, time-of-day, timer-race.
- `demo.txt`: `poltergeist demo`, replaying the recorded order-dependence exorcism.

## POLTERGEIST bug found

The agent's file writes on Windows put a UTF-8 byte order mark at the start of two files it edited. POLTERGEIST now tells the agent not to write one, and the diff parser ignores a leading BOM when comparing lines (E-4). Self-tests cover both. The recorded patches are unchanged, so two of them still show the BOM the agent wrote.