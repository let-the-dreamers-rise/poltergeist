# Tasks (do the demo moment end to end first)
1. haunted-demo/ with 6 planted real-world flake patterns, plus stable control tests
2. The chaos layer: a Vitest setup with seeded random, fake clock offsets, order shuffle, and timer/setImmediate jitter (with self-tests)
3. `scan`: N runs, failure rates, and the flicker strip in the terminal
4. `possess`: fast-check search and shrink over the chaos vector, plus possession.json and the autopsy
5. Exorcist: the kiro-cli headless runner, verify.ts E-1..E-6, the revise loop, and patch output
6. The haunted HTML report
7. Reproduce one real open-source flaky issue end to end
8. README casebook, the Kiro write-up, an MIT license, and an npm-publishable package; deploy the report demo to a static host
