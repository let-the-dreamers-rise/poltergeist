# SPIKE LOG (one line per Kiro call)

| # | task | engine | wall time | credits | result |
|---|---|---|---|---|---|
| 1 | task 1 haunted-demo (6 flakes + 7 controls) | v3 headless | 1392s (ended on Kiro auth-refresh network error after writing files) | 1.39 | 20 local runs: order-dependence 11/20, shared-state-leak 9/20, network-latency 3/20, unseeded-random 2/20; time-of-day and timer-race 0/20 (need chaos layer); controls 0/20 |
| 2 | task 2 chaos layer | v3 headless | 939s | 4.58 | exit 0; gate run by driver |
| task2 | GATE GREEN | | | | npm test + tsc pass |
| note | tasks 3-6 calls failed instantly (exit 2): PowerShell 5.1 split the prompt at embedded double quotes. No code written, empty commits removed. Driver fixed to strip double quotes; rerunning. | | | 0 | |
