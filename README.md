# POLTERGEIST

Live: https://poltergeist-psi.vercel.app

**It turns a 1-in-30 ghost into a 30-in-30 bug, then proves it is gone.**

![The POLTERGEIST landing page: a ghost drawn from test-result glyphs, with real numbers from the haunted-demo run](docs/screens/site-1440-hero-alone.png)

Every team has tests that fail at random and "pass on retry". Most tools detect them and quarantine them. POLTERGEIST reproduces the failure and fixes it.

1. **Possess.** Rerun the test under control of every source of nondeterminism: `Math.random`, the clock, test order, timer jitter and fetch latency. A fast-check search over that chaos vector finds a *possession seed*. It then shrinks the seed until only the perturbations that matter are left, and the test fails every time.
2. **Autopsy.** A timeline of the race: which perturbation, at which line, broke which assertion.
3. **Exorcise.** A Kiro agent, running headless in a git worktree, gets the seed, the autopsy and the code, and writes the fix. Deterministic code (`src/exorcist/verify.ts`) accepts or rejects it against six rules. Only then is a patch produced, with the seed pinned as a regression test.

## Try it in 30 seconds

No Kiro account and no credits. Node 22 or newer. From an empty folder:

```
npx -y github:let-the-dreamers-rise/poltergeist demo
```

Or from a clone:

```
git clone <this repo> poltergeist && cd poltergeist
npm install
npm run poltergeist -- demo
```

The demo runs on the bundled `haunted-demo` (six real flake patterns plus seven stable tests). It scans the suite, possesses the most haunted test, replays a recorded exorcism with `exorcise --dry-run`, and writes `report/index.html`. It takes about a minute (63 s on the build machine). Open the report in a browser.

The replayed exorcism is a real one: the headless Kiro agent fixed that test on this machine, and the demo replays its stored record and patch without calling Kiro again. Scan rates change from run to run, because the flakes are random.

Real output (`docs/runs/demo.txt`, trimmed):

```
1/4  scan: 12 runs of the suite, each under its own chaos seed

TEST                                            FLICKER         RATE  VERDICT
──────────────────────────────────────────────  ────────────  ──────  ─────────
catalog prices a vip seat                       ☠☠█☠███☠☠█☠☠   58.3%  HAUNTED
shared cart starts empty                        ██☠█☠☠☠██☠██   41.7%  HAUNTED
reads seat availability                         █☠██☠██☠███☠   33.3%  HAUNTED
offers a valid next slot                        █☠███☠█☠█☠██   33.3%  HAUNTED
captures payment before sending the receipt     ████████☠█☠█   16.7%  HAUNTED
gives 20 bookings unique ids                    █████☠██████    8.3%  HAUNTED
stable controls counts seats in a fresh cart    ████████████    0.0%  STABLE
...

✗ 6 haunted, 0 possessed, 7 stable of 13 tests over 12 runs

2/4  possess: trapping "catalog prices a vip seat"

searching the chaos space with fast-check (seed 1, up to 60 probes)

  ✗ found   probe  1  seed=99985 randomSeed=0 shuffleOrder=true timerJitterMs=4 clockOffsetMs=15438574 fetchLatencyMs=[3,27]
  ↓ shrunk  probe  2  seed 99985 → 0
  ↓ shrunk  probe  4  drop timerJitterMs
  ↓ shrunk  probe  6  drop clockOffsetMs
  ↓ shrunk  probe  8  drop fetchLatencyMs

before  ☠☠█☠███☠☠█☠☠  7 in 12  random chaos: the ghost
after   ☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠  30 in 30 possession seed: the bug

possession seed  seed=0 randomSeed=0 shuffleOrder=true
failure          catalog not loaded

✗ POSSESSED: the seed fails 30 of 30 runs (E-1 met)

3/4  exorcise --dry-run: replaying a recorded exorcism, no credits spent

CHECK  RULE                            RESULT
─────  ──────────────────────────────  ──────
E-1    seed reproduces before the fix  ✓ pass
E-2    seed passes after the fix       ✓ pass
E-3    500 chaos seeds + full suite    ✓ pass
E-4    test not weakened               ✓ pass
E-5    only autopsy files touched      ✓ pass
E-6    regression test pins the seed   ✓ pass

seed failure rate  30/30 (100.0%) → 0/30 (0.0%)
revisions 1   duration 479.3s

✓ EXORCISED: all six seals hold

4/4  report: the séance record

✓ wrote report\index.html (205 KB, one file, no network)
```

## Install

POLTERGEIST works on Vitest projects. The exorcism step needs [Kiro CLI](https://kiro.dev) signed in under your own account. Scan, possess, replay and report do not need Kiro.

```
npm install --save-dev <path or git URL of this repo>
kiro-cli powers install ./power      # optional: the Kiro Power
npx poltergeist init                 # copies the exorcist agent and the weakening fence into ./.kiro
```

## Commands

| Command | What it does |
|---|---|
| `poltergeist scan [--root .] [--runs 30]` | Runs the suite N times, each under a random chaos seed. Prints a failure rate and a flicker strip per test. Writes `.poltergeist/scan.json`. |
| `poltergeist possess --from-scan` or `--file <f> -t <name>` | Searches and shrinks to a possession seed. Writes `possession.json` and `autopsy.md` under `.poltergeist/possessions/<slug>/`. |
| `poltergeist replay <possession.json>` | Reruns a seed 30 times. |
| `poltergeist exorcise <possession dir> [--dry-run]` | Calls the Kiro agent, verifies its fix, and writes `exorcism.patch` and `exorcism.json`. `--dry-run` replays a stored exorcism. |
| `poltergeist verify <possession dir> --workdir <dir>` | Runs E-1..E-6 on a fix you made by hand. |
| `poltergeist report [--demo] [--site]` | Writes `report/index.html`, or `site/index.html` (the landing page). |
| `poltergeist demo [--runs 12]` | The 30-second path above. |
| `poltergeist init` | Copies the exorcist agent and the weakening fence into `./.kiro`. |
| `poltergeist fence` | The check behind the weakening-fence hook. |

A typical session on your own repo:

```
npx -y github:let-the-dreamers-rise/poltergeist scan --root . --runs 30
npx -y github:let-the-dreamers-rise/poltergeist possess --root . --from-scan
npx -y github:let-the-dreamers-rise/poltergeist exorcise .poltergeist/possessions/<slug>
npx -y github:let-the-dreamers-rise/poltergeist report
```

### Real output: `scan` (30 runs, `docs/runs/scan.txt`)

```
┌──────────────────────────────────────────────┐
│ POLTERGEIST · scan of haunted-demo · 30 runs │
└──────────────────────────────────────────────┘

TEST                                            FLICKER                           RATE  VERDICT
──────────────────────────────────────────────  ──────────────────────────────  ──────  ─────────
catalog prices a vip seat                       ☠☠█☠███☠☠█☠☠☠☠☠☠☠█☠☠██☠█☠██☠██   56.7%  HAUNTED
shared cart starts empty                        ██☠█☠☠☠██☠███████☠██☠☠█☠█☠☠█☠☠   43.3%  HAUNTED
offers a valid next slot                        █☠███☠█☠█☠██☠█☠██☠☠████☠█☠████   33.3%  HAUNTED
reads seat availability                         █☠██☠██☠███☠█☠██☠████☠☠███████   26.7%  HAUNTED
captures payment before sending the receipt     ████████☠█☠██████☠██☠████☠████   16.7%  HAUNTED
gives 20 bookings unique ids                    █████☠████████☠███████████████    6.7%  HAUNTED
stable controls counts seats in a fresh cart    ██████████████████████████████    0.0%  STABLE
...

✗ 6 haunted, 0 possessed, 7 stable of 13 tests over 30 runs
```

### Real output: `possess` (`docs/runs/possess-time-of-day.txt`)

```
searching the chaos space with fast-check (seed 1, up to 60 probes)

  ✗ found   probe  1  seed=99985 randomSeed=0 shuffleOrder=true timerJitterMs=4 clockOffsetMs=17939501 fetchLatencyMs=[3,27]
  ↓ shrunk  probe  2  seed 99985 → 0
  ↓ shrunk  probe  3  drop shuffleOrder
  ↓ shrunk  probe  4  drop timerJitterMs
  ↓ shrunk  probe  6  clockOffsetMs 17939501 → 17639501
  ↓ shrunk  probe  7  drop fetchLatencyMs

before  █☠███☠█☠█☠██☠█☠██☠☠████☠█☠████  10 in 30  random chaos: the ghost
after   ☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠  30 in 30 possession seed: the bug

possession seed  seed=0 randomSeed=0 clockOffsetMs=17639501
failure          expected 24 to be less than 24

✗ POSSESSED: the seed fails 30 of 30 runs (E-1 met)
```

### Real output: `exorcise`, with a live Kiro call (`docs/runs/exorcise-time-of-day.txt`)

```
  worktree <tmp>/poltergeist-wt-4NV67F/tree on branch exorcist/time-of-day--offers-a-valid-next-slot (base 43ab73a)
  E-1 pass: seed fails 30 of 30 runs before the fix (needs 29)
  revision 1/4: asking the exorcist agent
  E-1 pass: seed fails 30 of 30 runs before the fix (needs 29)
  E-2 pass: seed fails 0 of 30 runs after the fix (needs 0)
  E-3 pass: 500 chaos vectors: 0 failed (sample seed 2012114882); full suite: 15 tests, 0 failed, 1 other known ghost ignored
  E-4 pass: no assertion removed or loosened, no skip, retry or longer timeout in 2 changed files
  E-5 pass: changed src/slots.ts, tests/time-of-day.possessed.test.ts; all inside the autopsy scope
  E-6 pass: tests/time-of-day.possessed.test.ts pins a fixed clock and runs in 38 ms

seed failure rate  30/30 (100.0%) → 0/30 (0.0%)
patch    exorcism.patch: haunted-demo/src/slots.ts, haunted-demo/tests/time-of-day.possessed.test.ts
branch   exorcist/time-of-day--offers-a-valid-next-slot
revisions 1   duration 432.2s

✓ EXORCISED: all six seals hold
```

"1 other known ghost ignored" means E-3 skips the other planted flakes in the suite, which are not this exorcism's job.

## The exorcism canon

No fix ships unless all of these hold. The agent proposes; deterministic code accepts or rejects. Each rule is one function in `src/exorcist/verify.ts` (`checkE1` to `checkE6`).

- **E-1** The possession seed reproduces the failure in at least 29 of 30 runs before the fix.
- **E-2** After the fix, the seed passes 30 of 30 runs.
- **E-3** After the fix, 500 random chaos seeds pass, and the full original suite passes.
- **E-4** The fix does not weaken the test: no deleted or loosened assertions, no added skip or retry, no longer timeouts.
- **E-5** The fix only touches files named in the autopsy, plus the new regression test.
- **E-6** The regression test pins the possession seed and runs in under 2 seconds.

If a check fails, its name and evidence go back to the agent. After 4 rejected revisions the answer is "ghost too strong".

## Results on `haunted-demo`

Every number comes from a real run on the build machine (Windows): a 30-run `scan`, `possess`, and `exorcise` with the headless Kiro agent. No dry runs and no fixtures. Full logs are in `docs/runs/`, the patches in `report/demo-data/possessions/*/exorcism.patch`.

| Ghost | Failure rate before (30-run scan) | Possession seed | Revisions | E-1..E-6 | After | The agent's fix |
|---|---|---|---|---|---|---|
| Order dependence: `catalog prices a vip seat` | 17/30 (56.7%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | `priceOf` loads the catalog lazily |
| Time of day: `offers a valid next slot` | 10/30 (33.3%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | `(hour + 1) % 24` |
| Timer race: `captures payment before sending the receipt` | 5/30 (16.7%) | 30/30 | 1 | all pass | 0/30 seed, 0/500 chaos | the receipt is sent only after the capture finishes |
| Shared-state leak: `shared cart starts empty` | 13/30 (43.3%) | 30/30 | not run | not run | not run | |
| Network latency: `reads seat availability` | 8/30 (26.7%) | 30/30 | not run | not run | not run | |
| Unseeded random: `gives 20 bookings unique ids` | 2/30 (6.7%) | 30/30 | not run | not run | not run | |

All six ghosts were possessed at 30 of 30. Three were exorcised, each on the first revision, in 479 s, 432 s and 419 s. The other three exorcisms have not been run yet.

### The six ghosts

| # | Ghost | Root cause | Correct fix |
|---|---|---|---|
| 1 | Order dependence | The test relies on module state that another test fills. It fails when it runs first. | Load the catalog in `beforeEach`, or load it lazily. |
| 2 | Time of day | `getHours() + 1` has no wrap, so at 23:xx it returns `"24:00"`. | `(hour + 1) % 24`, and inject the clock. |
| 3 | Unseeded random | Ids come from 1000 values, so 20 ids collide about 17% of the time. | `crypto.randomUUID()` or a counter. |
| 4 | Timer race | The receipt fires at a fixed 10 ms while payment takes 5 to 11 ms. | Await the capture, then send the receipt. |
| 5 | Shared-state leak | A singleton cart that no test resets. | Reset the cart in `beforeEach`. |
| 6 | Network latency | The fake service answers in 0 to 50 ms and the client times out at 42 ms. | Configure the timeout, make the fake latency deterministic. |

Details are in `haunted-demo/FLAKES.md`. The app code and its flaky tests stay as they are: they are the ghosts. Exorcisms run in a worktree, and their patches are stored, not applied.

## How it works

```mermaid
flowchart LR
  A[scan<br/>N runs, random chaos seeds] -->|failure rate per test| B[possess<br/>fast-check search]
  B -->|failing vector| C[shrink<br/>drop perturbations, zero seeds]
  C -->|confirm 29/30| D[possession.json<br/>+ autopsy.md]
  D --> E[git worktree]
  E --> F[kiro-cli chat --no-interactive<br/>--agent exorcist]
  F -->|proposed fix| G{verify.ts<br/>E-1..E-6}
  G -->|a check fails: evidence back,<br/>up to 4 revisions| F
  G -->|all six pass| H[exorcism.patch<br/>+ .possessed.test.ts]
  G -->|4 rejections| X[ghost too strong]
  D --> R[report/index.html]
  H --> R
```

- **Chaos layer** (`src/chaos/`). A Vitest setup file installs a seeded `Math.random`, a fake clock with an offset, a seeded test-order shuffle, timer and `setImmediate` jitter, and fetch latency. A chaos vector says which of these are on and with which values. A field that is absent is switched off.
- **Search** (`src/possess/`). The fast-check property is "the test passes under chaos(vector)". fast-check's own shrinker then removes perturbations and zeroes seeds while the test still fails. POLTERGEIST runs the next shrink candidates in parallel ahead of time and caches results, because each probe is a real Vitest run. The shrunk vector is confirmed with 30 runs.
- **Exorcist** (`src/exorcist/`). `kiro.ts` builds the prompt (the canon, `possession.json`, `autopsy.md` and, on a revision, why the last fix was rejected) and runs:

  ```
  kiro-cli chat --no-interactive --agent exorcist --trust-tools=fs_read,fs_write,execute_bash "<prompt>"
  ```

  It sets `POLTERGEIST_EXORCISM`, which switches on the weakening-fence hook. `verify.ts` then runs the canon in plain code. Your code never leaves your machine: Kiro runs locally under your account.
- **Report** (`src/report/`). One self-contained HTML file with inlined fonts, scripts and data. It needs no network.

## The Kiro Power

`power/` is a Kiro Power in the Agent Plugins format:

```
power/
  plugin.json                 manifest (name, version, keywords)
  skills/exorcise/SKILL.md    the scan, possess, exorcise, report procedure
  dev.kiro/
    INSTRUCTIONS.md           overview shown on activation
    steering/                 product.md, tech.md, exorcism-canon.md
    agents/exorcist.*         the headless agent, with the canon in its prompt
    hooks/                    weakening-fence.json, report-regen.json
```

Install it with `kiro-cli powers install ./power`. Remove it with `kiro-cli powers uninstall poltergeist`. Kiro does not register agents from an installed Power, so run `npx -y github:let-the-dreamers-rise/poltergeist init` to copy the exorcist agent into `./.kiro/agents`.

How Kiro was used to build POLTERGEIST is in [KIRO.md](KIRO.md).

## Limitations

- **Vitest only.** Jest is not supported yet.
- **No microtask reordering.** The design calls for fast-check's scheduler to reorder promises. It is not implemented. Races that only show up under a different microtask order will not be found.
- **Three of six exorcised.** The shared-state, network-latency and unseeded-random ghosts are possessed but not yet exorcised. No real open-source flaky issue has been reproduced yet.
- **The seed is tied to the machine.** Timer and latency races depend on real timing. A possession seed found on one machine may reproduce less often on a faster or slower one. E-1 is checked again before every exorcism for this reason.
- **The network-latency possession goes through `Math.random`.** The fake service draws its delay from `Math.random`, so the shrunk seed is a `randomSeed` and the `fetchLatencyMs` perturbation is dropped.
- **E-6 checks the pin by text.** It looks for the seed values (or a fixed clock) in the new test's source. When the shrunk vector has no seed values, as for order dependence and the timer race, the check reports "pins no seed values" and passes on runtime alone.
- **Slow.** A possession takes one Vitest run per probe. An exorcism took 7 to 8 minutes. `npm test` takes several minutes because it starts nested Vitest runs.
- **Tested on one machine.** All recorded runs are from one Windows laptop. The hooks were written against Kiro's documented schema but have not been seen to fire in a live Kiro IDE session.
- **Hero FPS** was measured only in headless Chromium with software rendering: 33 to 35 fps at 1440×900 and 60 fps at 390×844 (`BUILD-LOG.md`).

## Development

```
npm test           # self-tests (several minutes; they start nested Vitest runs)
npx tsc --noEmit
npm run pages      # rebuild report/index.html and site/index.html from the bundled demo data
npm run screens    # Playwright design gate, screenshots in docs/screens/
```

## Licence

MIT (`LICENSE`). No tests were harmed.
