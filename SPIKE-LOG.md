# SPIKE LOG (one line per Kiro call)

| # | task | engine | wall time | credits | result |
|---|---|---|---|---|---|
| 1 | task 1 haunted-demo (6 flakes + 7 controls) | v3 headless | 1392s (ended on Kiro auth-refresh network error after writing files) | 1.39 | 20 local runs: order-dependence 11/20, shared-state-leak 9/20, network-latency 3/20, unseeded-random 2/20; time-of-day and timer-race 0/20 (need chaos layer); controls 0/20 |
| 2 | task 2 chaos layer | v3 headless | 939s | 4.58 | exit 0; gate run by driver |
| task2 | GATE GREEN | | | | npm test + tsc pass |
| note | tasks 3-6 calls failed instantly (exit 2): PowerShell 5.1 split the prompt at embedded double quotes. No code written, empty commits removed. Driver fixed to strip double quotes; rerunning. | | | 0 | |
| task3 | run ended with error, retry 1 | v3 | 24s | 0 | {"type":"runError","data":{"sessionId":"sess_3990471f-25e3-45ec-90a3-d84a48e440b5","stage":"prompt","message":"Kiro could not load the available models. Please try again. (code -32000): {\"errorType\":\"ModelRegistryUnavailableError\",\"retryErrorType\":\"SERVER_ERROR\"}","errorType":"ModelRegistryUnavailableError","retryErrorType":"SERVER_ERROR"}} |
| task3 | main call | v3 | 599s | 1.98 | exit 0 |
| task3 | GATE GREEN | | | | npm test + tsc pass |
| task4 | main call | v3 | 3830s | 22.18 | exit 0 |
| task4 | fix 1 | v3 | 775s | 1.63 | exit 0 |
| task4 | GATE GREEN | | | | npm test + tsc pass |
| task5 | main call | v3 | 3217s | 21.67 | exit 0 |
| task5 | GATE GREEN | | | | npm test + tsc pass |
| task6 | main call | v3 | 3646s | 40.88 | exit 0 |
| task6 | GATE GREEN | | | | npm test + tsc pass |
| handoff | old driver stopped after task6, guarded driver takes over 2026-12-04T17:31:55 | | | | |
| task9 | main call | v3 | 1567s | 15.64 | exit 0 |
| task9 | GATE GREEN | | | | tests: Duration  255.63s (tests 99%); tsc exit 0 |
| p1-live-exorcisms | main call | v3 | 3543s | 10.04 | exit 0 |
| p1-live-exorcisms | GATE GREEN | | | | tests: Duration  673.24s (tests 99%); tsc exit 0 |
| p2-design-pass | call failed (exit 1), attempt 1 | v3 | 4441s | 0 | {"type":"runError","data":{"sessionId":"sess_a3799dab-89e1-427a-9a00-362911743585","stage":"prompt","message":"Internal error (code -32603): |
| p2-design-pass | main call | v3 | 4441s | 0 | exit 1 |
| p2-design-pass | KIRO CALL FAILED, moving on | | | | exit 1 |
| handoff2 | stashed partial p5 start (stash@{0}) | | | | |
| handoff2 | queue reordered after p2 (p3 dropped) 2026-12-04T20:28:15 | | | | |
| p5-hardening | main call | v3 | 9644s | 89.16 | exit 0 |
| p5-hardening | GATE GREEN | | | | tests: Duration  153.71s (tests 97%, import 2%); tsc exit 0 |
| handoff4 | parallel lanes: lane A (C:\pg\laneA) runs p1b; lane B (C:\pg\laneB) runs p2b; lane V video kit; docs lane runs README/KIRO.md; all --model claude-opus-5.5 2026-12-04T23:12:36 | | | | |
| handoff5 | merge queue: A, B, V, rerecord, docs, then K/C/P/R only if green by 01:15; final gate; numbers; judge if by 01:30 2026-12-04T23:25:04 | | | | |
| merge:lane/exorcisms|C:\pg\laneA\.lane-done | merged | | | | docs-only change: tsc exit 0 (test suite skipped, no code changed) |
| merge:lane/design|C:\pg\laneB\.lane-done | merged | | | | docs-only change: tsc exit 0 (test suite skipped, no code changed) |
| lv-video | call failed (exit 98), attempt 1 | v3 | 3747s | 0 |  |
| lv-video | call failed (exit 98), attempt 1 | v3 | 2489s | 0 |  |
| lv-video | main call | v3 | 2489s | 0 | exit 98 |
| lv-video | KIRO CALL FAILED, moving on | | | | exit 98 |
| merge:lane/video|C:\pg\laneV\.lane-done | merged | | | | docs-only change: tsc exit 0 (test suite skipped, no code changed) |
| lr-realworld | main call | v3 | 4804s | 48.1 | exit 0 |
| lr-realworld | GATE GREEN | | | | docs-only change: tsc exit 0 (test suite skipped, no code changed) |
