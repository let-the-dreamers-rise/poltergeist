# How Kiro built POLTERGEIST

Kiro wrote almost all of the code in this repo. A person wrote the spec, the steering files and the task prompts, ran a small driver script, and read the results. Kiro ran headless, one task per call, and a gate decided whether its work was kept. Every claim below points to a file or a commit you can check.

Kiro is also part of the product. `poltergeist exorcise` calls a Kiro agent headless to fix the flaky test, and plain code then checks that fix.

## 1. Spec-driven development

The spec is in `.kiro/specs/poltergeist/`.

**`requirements.md`** has five requirements in EARS form. Each one maps to code with the same numbers:

| Requirement (EARS) | Where it lives |
|---|---|
| R1: WHEN the user runs `poltergeist scan` THE SYSTEM SHALL run the tests N times (default 30) under random chaos seeds and report each test's failure rate. | `src/scan/`, `--runs 30` default |
| R2: WHEN a test fails at least once THE SYSTEM SHALL search with fast-check and shrink to a minimal possession seed that fails in at least 29 of 30 runs. | `src/possess/search.ts`; `E1_MIN_FAILURES = 29` in `src/exorcist/verify.ts:15` |
| R3: IF verification fails THEN THE SYSTEM SHALL return the failing check and seed to the agent (up to 4 revisions), and otherwise report "ghost too strong". | the revise loop in `src/exorcist/`; `rejected` in the prompt built by `src/exorcist/kiro.ts` |
| R4: THE SYSTEM SHALL generate a static haunted HTML report. | `src/report/`, `report/index.html` |
| R5: THE SYSTEM SHALL never upload code. Judges can run it with no credits. | Kiro runs locally; `exorcise --dry-run` and `poltergeist demo` |

**`tasks.md`** lists ten tasks. Its first line is "do the demo moment end to end first". That line set the order: build the ghosts, then the chaos layer, then scan, possess and exorcise, then the report.

Each task became one headless Kiro call. Each prompt started with "Read .kiro/steering/*.md, .kiro/specs/poltergeist/*.md and haunted-demo/FLAKES.md first", then gave the task number and its acceptance details. The prompts are in `.lane-prompts/task*.md`. For example, `task2.md` says "Implement ONLY task 2 of tasks.md (the chaos layer)". It then defines the `ChaosVector` type that every later task uses.

The git history follows the task list:

```
04f2b48 feat(demo): haunted-demo with 6 planted flake patterns and stable controls (Kiro task 1)
2a55b7b feat: task2 (Kiro-generated, gate green)
583db5e feat: task3 (Kiro-generated, gate green)
d81496a feat: task4 (Kiro-generated, gate green)
b13388d feat: task5 (Kiro-generated, gate green)
7f8ba2d feat: task6 (Kiro-generated, gate green)
43ab73a feat: task9 (Kiro-generated, gate green)     # tasks 8 and 9: Power, hooks, demo
982237a feat: p1-live-exorcisms (Kiro-generated, gate green)
252e51f wip: p2-design-pass (Kiro call failed, partial work kept)
```

Task 7 (reproduce a real open-source flaky issue) is not done yet. Task 10 is this write-up and packaging.

## 2. Steering

There are four steering files in `.kiro/steering/`. Kiro loads them for every call. Here is what each one changed in Kiro's output.

**`product.md`** names the three steps: Possess, Autopsy, Exorcise. Kiro used them as the command names (`possess`, `exorcise`) and as the verdicts in the terminal output (`HAUNTED`, `POSSESSED`, `EXORCISED`). The judges' line in the file ("a 1-in-30 ghost into a 30-in-30 bug") became the before/after strip that `possess` prints: `10 in 30 random chaos: the ghost` against `30 in 30 possession seed: the bug`.

**`tech.md`** fixed the architecture before any code existed:
- the chaos controls: seeded `Math.random`, clock offset, order shuffle, timer jitter, fetch latency;
- the search engine: fast-check;
- the exact agent call: `kiro-cli chat --no-interactive --agent exorcist`;
- "up to 4 revisions".

Kiro built these as written. The command line is in `src/exorcist/kiro.ts:35`. `tech.md` also asks for microtask reordering through fast-check's scheduler. Kiro did not build that, and no gate checked for it. It is listed as a limitation in the README.

**`exorcism-canon.md`** states six rules, E-1 to E-6, and ends with "Each rule maps to a check in exorcist/verify.ts". Kiro followed that literally:
- One function per rule: `checkE1` (`verify.ts:28`) to `checkE6` (`verify.ts:115`).
- The rules' numbers became named constants: `E1_MIN_FAILURES = 29`, `SEED_RUNS = 30`, `CHAOS_RUNS = 500`, `REGRESSION_TEST_BUDGET_MS = 2000`.
- The same canon is in three more places: the exorcist agent's `resources`, the agent prompt (`kiro.ts`), and the Power.
- The weakening-fence hook reuses the E-4 detector (`src/exorcist/weaken.ts`), so the hook and the verifier cannot disagree.

**`design.md`** was added in commit `5429d35`, after the report already existed. It sets a quality gate. Kiro must:
- screenshot both pages at 1440×900 and 390×844;
- write down 5 concrete weaknesses, fix them, and re-shoot;
- measure hero FPS;
- check console errors, layout shift and contrast.

Without this file, task 6 would have ended when `npm test` passed. With it, Kiro wrote `scripts/screens.ts` (Playwright) and ran two critique rounds, recorded in `BUILD-LOG.md`. The gate found real bugs that the unit tests had missed (see section 8). The older screenshots are kept in `docs/screens/before/` for comparison.

## 3. Custom agent: the exorcist

The agent is defined in `.kiro/agents/exorcist.json` and `exorcist.md`:
- **Tools:** read, write and shell.
- **Resources:** the canon, product and tech steering files.
- **Prompt:** "Fix the root cause … Never weaken assertions, and never add retries, skips or longer timeouts. Add regression test <name>.possessed.test.ts pinning the seed."

The product itself calls this agent. For each attempt, `poltergeist exorcise`:
1. Creates a git worktree on a new branch.
2. Runs, from `src/exorcist/kiro.ts:35` and `:76`:
   ```
   kiro-cli chat --no-interactive --agent exorcist --trust-tools=fs_read,fs_write,execute_bash "<prompt>"
   ```
   It sets `POLTERGEIST_EXORCISM=1` in the agent's environment. The prompt holds the canon, `possession.json`, `autopsy.md` and, on a revision, the checks that failed last time with their evidence.
3. Runs E-1..E-6 in plain code. The agent's own opinion that it is done counts for nothing.

Three real runs are recorded in `docs/runs/exorcise-*.txt`:

| Ghost | Agent's fix | Revisions | Wall time |
|---|---|---|---|
| Order dependence | `priceOf` loads the catalog lazily | 1 | 479 s |
| Time of day | `(hour + 1) % 24` | 1 | 432 s |
| Timer race | the receipt waits for the capture | 1 | 419 s |

All three passed every check on the first revision. So the revise loop has been exercised only by self-tests, not by a real rejection.

`poltergeist init` copies the agent into a user's `.kiro/agents`. The reason is in section 6.

## 4. Agent hooks

There are four hook files in `.kiro/hooks/` (schema `v1`, summary in `.kiro/hooks/README.md`):

| File | Trigger | What it automates |
|---|---|---|
| `verify-on-save.json` | `PostFileSave` on `src/chaos/**` and `src/exorcist/**` | Runs `npx vitest run tests/chaos.test.ts tests/exorcist.test.ts`. A change to the engine must still catch the planted flakes and must never flag the stable controls. |
| `canon-sync.json` | `PostFileSave` on `exorcism-canon.md` | An agent hook: it asks Kiro to keep `verify.ts`, `render.ts` and `tests/exorcist.test.ts` at exactly one check per E-n, and to copy the canon into the Power. |
| `weakening-fence.json` | `PreToolUse` on write tools | Runs `poltergeist fence`. During an exorcist run it denies a write that removes or loosens an `expect()`, or adds `.skip`, a retry or a longer timeout. Outside an exorcist run it does nothing. |
| `report-regen.json` | `PostTaskExecution` | Runs `poltergeist report` to rebuild `report/index.html` after a spec task. |

The weakening fence enforces E-4 while the agent is writing, before `verify.ts` sees anything. Self-tests:
- `tests/fence.test.ts`: denies with exit 2 during a run, does nothing outside one, compares a whole-file write with the file on disk.
- `tests/power.test.ts`: checks that the hook files exist and that `verify-on-save` is scoped correctly.

**Limitation:** the trigger names come from Kiro's docs. The build ran through headless `kiro-cli` calls, and no hook was seen firing inside a live Kiro IDE session (`BUILD-LOG.md`, tasks 8 and 9).

## 5. Property-based testing: fast-check is the engine

fast-check is the core of `possess`, not a side tool.

**The arbitrary** is in `src/possess/arbitrary.ts`. It is a `fc.record` over the chaos vector, with only `seed` and `randomSeed` required. Every other field is optional, and an absent field means that perturbation is off. Seeds are `fc.option(..., { nil: 0 })`, so they can shrink to 0. The hour of the clock offset is weighted toward 23, with the comment "the last hour of the day is where date bugs live".

**The property** is in `src/possess/search.ts:116-131`: `fc.asyncProperty(arbitrary, async (vector) => !result.failed)`. In words: "the test passes under chaos(vector)". `fc.check` with a fixed fast-check seed looks for a counterexample.

**Shrinking** is fast-check's own shrinker. Dropping optional keys and zeroing seeds gives the minimal set of perturbations. Each probe is a real Vitest run, which is slow. To save time, POLTERGEIST:
- predicts fast-check's next shrink candidates (`shrinkNeighbours`) and runs them in parallel ahead of time;
- caches every result;
- marks large numbers `fc.noShrink`, so fast-check does not spend one Vitest run per step walking a seed down.

**Confirmation:** the shrunk vector must then fail at least 29 of 30 runs (`probe.ts`, `meetsE1`). If it does not, the search tries the next fast-check seed.

E-3 reuses the same arbitrary: `fc.sample(chaosVectorArbitrary(now), { numRuns: 500 })` gives the 500 chaos seeds that a fix must survive (`verify.ts:76`).

### What it found that plain test runs missed

- **Two ghosts never appeared without chaos.** Before the chaos layer existed, the demo suite ran 20 times (`SPIKE-LOG.md`, row 1). Time-of-day and timer-race failed 0 of 20 times. Under the chaos search, time-of-day failed on probe 1 and shrank to a single clock offset at 23:xx with `expected 24 to be less than 24`. Timer race shrank to `timerJitterMs=27` alone.
- **Shrinking corrected our description of a ghost.** We planted the network-latency flake as a latency bug. The shrinker dropped `fetchLatencyMs` and kept only `randomSeed=29368`. The fake service draws its delay from `Math.random`, so the cause is the random draw, not the latency injection (`docs/runs/possess-network-latency.txt`).
- **The rarest ghost took more than one search.** Unseeded random fails about 7% of the time. Attempt 1 found no failing vector, and attempt 2 found one at probe 16. The fallback to the next fast-check seed is there for this case.
- **Two ghosts need no perturbation at all.** Shared state and unseeded random shrank to an empty set of perturbations: they fail from file order or a seed alone. The search reports that instead of inventing a cause.

The self-tests in `tests/possess.test.ts` pin fast-check seed 1 and a fixed clock. They assert the exact minimal set for each ghost: `["clockOffsetMs"]` for time of day, `["shuffleOrder"]` for order dependence, and `[]` for shared state and unseeded random. They also assert that two runs give the same vector and the same number of shrink steps.

To be precise about what is not claimed: no property test found a bug in POLTERGEIST's own code. The bugs listed in section 8 were found by the gate, the design screenshots, and the live exorcisms.

## 6. Kiro Power

`power/` packages POLTERGEIST as a Kiro Power in the Agent Plugins format:

| File | What it holds |
|---|---|
| `plugin.json` | name `poltergeist`, keywords such as "flaky test", "passed on retry", "vitest" |
| `skills/exorcise/SKILL.md` | the scan, possess, exorcise, report procedure |
| `dev.kiro/INSTRUCTIONS.md` | the overview shown on activation |
| `dev.kiro/steering/` | `product.md`, `tech.md`, `exorcism-canon.md` |
| `dev.kiro/agents/exorcist.*` | the exorcist agent |
| `dev.kiro/hooks/` | `weakening-fence.json`, `report-regen.json` |

Install and remove it:

```
kiro-cli powers install ./power
kiro-cli powers uninstall poltergeist
npx -y github:let-the-dreamers-rise/poltergeist init      # copies the exorcist agent and the fence into ./.kiro
```

Kiro installed the Power from the path during task 9, and it was uninstalled after the check. The same check showed that Kiro does not register agents from an installed Power, so `poltergeist init` copies the agent and keeps any existing files.

`tests/power.test.ts` checks that:
- the manifest is complete;
- the steering is copied unchanged;
- the agent prompt contains the canon;
- `init` does not overwrite a user's files.

## 7. The headless autopilot that built it

The build ran unattended. A PowerShell driver ran one `kiro-cli` call per task:

```
kiro-cli chat --no-interactive --v3 --trust-workspace --trust-tools=fs_read,fs_write,execute_bash --output-format stream-json "<task prompt>"
```

After each call the driver ran the gate: `npm test` and `npx tsc --noEmit`.
- **Gate green:** the work was committed as `feat: <task> (Kiro-generated, gate green)`.
- **Gate red:** Kiro got up to 3 "fix" calls, each with the last 120 lines of gate output. If the gate stayed red, the work was committed as `wip:`.
- **Watchdog:** a call was killed if it had run over 40 minutes and had written nothing for 15.

The driver lives in the main checkout as `.poltergeist/drive.ps1`, which is gitignored. The docs lane uses the same flags (`.lane.ps1`).

Real per-call numbers from `SPIKE-LOG.md`:

| Task | Wall time | Credits | Result |
|---|---|---|---|
| 1 haunted-demo | 1392 s | 1.39 | files written, then the call ended on an auth-refresh network error |
| 2 chaos layer | 939 s | 4.58 | gate green |
| 3 scan | 24 s + 599 s | 0 + 1.98 | first call: `ModelRegistryUnavailableError`; retry green |
| 4 possess | 3830 s + 775 s | 22.18 + 1.63 | gate red, one fix call, then green |
| 5 exorcist | 3217 s | 21.67 | gate green |
| 6 report | 3646 s | 40.88 | gate green |
| 9 Power, hooks, demo | 1567 s | 15.64 | gate green (test run 256 s) |
| p1 live exorcisms | 3543 s | 10.04 | gate green (test run 673 s) |
| p2 design pass | 4441 s | 0 | Kiro internal error (-32603); partial work kept as `wip` |

The total is about 6.7 hours of Kiro time and 119.97 credits (`STATUS.txt`). Task 6, the report and landing page, cost the most at 40.88 credits, because the design gate made Kiro screenshot, critique and fix its own pages.

## 8. Where Kiro's first attempt was wrong, and what corrected it

**The exorcist wrote a byte order mark on Windows.** In the live exorcisms (`982237a`), the agent's file writes put a UTF-8 BOM at the start of the files it edited. E-4 compares diff lines, so a BOM makes an unchanged line look changed. The task prompt required that any POLTERGEIST bug found in a live run be fixed with a self-test and rerun. Kiro fixed it in two places:
- `src/exorcist/diff.ts:10` strips a leading `\uFEFF` before comparing lines.
- The agent prompt (`kiro.ts`) now says "Write files as UTF-8 without a byte order mark and keep each file's existing line endings."

Both have tests in `tests/exorcist.test.ts`. The recorded patches were left as the agent wrote them, so two still show the BOM (`docs/runs/SUMMARY.md`).

**Task 4 overloaded the machine.** Kiro's first `possess` tests ran four ghost searches in parallel, each starting up to 10 child Vitest runs. Some went past the 60 s timeout ("vitest timed out"). The gate went red, and the driver sent the failing output back. In the fix call (775 s, 1.63 credits), Kiro added `src/chaos/limiter.ts`, a semaphore that caps child runs at `min(8, cpus/2)`, and `tests/limiter.test.ts`. Both are in `d81496a`.

**The first report used made-up exorcisms.** After task 6, `BUILD-LOG.md` said the three exorcism records were "hand-written fixtures … No real Kiro exorcism has been recorded yet". R5 and the README promise real replays, so task p1 ("produce REAL evidence, not fixtures") ran the real agent. The fixtures were replaced with real runs, and `docs/runs/SUMMARY.md` was written from them. The demo now replays a real exorcism.

**The design gate caught bugs that the tests missed.** These are from critique round 1 in `BUILD-LOG.md`:
- **Autopsy regex.** The autopsy timeline regex used `$` with the `m` flag and stopped at the first line, so autopsy cards showed only one row. Fixed, with a test.
- **Sideways scroll.** The page scrolled sideways by 299 px at 1440 and 441 px at 390. Grid children lacked `min-width: 0`.
- **Contrast.** Code line numbers had 3.75:1 contrast, below the 4.5:1 that `design.md` requires.
- **Font swap.** The font swap shifted the hero on load.
- **Frame rate.** Hero FPS was 20 to 27 in headless Chromium. Removing a full-screen `mix-blend-mode` and capping the device pixel ratio at 1.5 brought it to 33 to 35.

Round 2 cut the site's layout shift from 0.025 to 0.0003 and fixed a four-line headline.

Not every weakness was fixed. Round 2 records that "the ghost reads as a soft pyramid, not a hooded figure". The follow-up design pass failed with a Kiro internal error after 4441 s, and its partial work is commit `252e51f`.

**A driver bug, not a Kiro bug.** The first calls for tasks 3 to 6 failed at once with exit 2. PowerShell 5.1 split the prompt argument at embedded double quotes ("unexpected argument 'test' found"). No code was written, and the empty commits were removed. The driver now replaces double quotes before calling `kiro-cli` (`32d36bd`, `SPIKE-LOG.md`).

**A gap that is still open.** E-6 checks the pin by looking for seed values in the regression test's source. For order dependence and the timer race, the shrunk vector has no seed values to pin, so E-6 passed with "pins no seed values". That meets the letter of the canon but is weaker than its intent. It is listed in the README limitations.
