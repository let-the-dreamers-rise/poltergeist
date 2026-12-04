# SPIKE LOG (one line per Kiro call)

| # | task | engine | wall time | credits | result |
|---|---|---|---|---|---|
| 1 | task 1 haunted-demo (6 flakes + 7 controls) | v3 headless | 1392s (ended on Kiro auth-refresh network error after writing files) | 1.39 | 20 local runs: order-dependence 11/20, shared-state-leak 9/20, network-latency 3/20, unseeded-random 2/20; time-of-day and timer-race 0/20 (need chaos layer); controls 0/20 |
