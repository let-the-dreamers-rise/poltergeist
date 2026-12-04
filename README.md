# POLTERGEIST

**The exorcist for flaky tests.** Every team has tests that fail at random and "pass on retry". Other tools detect and quarantine them. POLTERGEIST captures the ghost and fixes it.

1. **Possess.** Rerun the test under control of every source of nondeterminism (`Math.random`, the clock, test order, timer jitter, fetch latency). A fast-check search over that chaos vector finds a *possession seed* and shrinks it until the test fails every time.
2. **Autopsy.** A timeline of the race: which perturbation, at which line, broke which assertion.
3. **Exorcise.** A Kiro agent, running headless in a git worktree, gets the seed, the autopsy and the code, and writes the fix. Deterministic code (`verify.ts`) accepts or rejects it against six rules. Only then is a patch produced, with the seed pinned as a regression test.

A 1-in-30 ghost becomes a 30-in-30 bug, then the fix is proven.

## Try it in 30 seconds

No Kiro account, no credits. Node 22 or newer.

```
npx poltergeist demo
```

It runs on the bundled `haunted-demo` (six real flake patterns plus seven stable controls) and takes under a minute: scan, possess the most haunted test, replay a recorded exorcism with `exorcise --dry-run`, then write `report/index.html`. Open that file in a browser.

From a clone of this repo: `npm install && npm run poltergeist -- demo`.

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

  ✗ found   probe  1  seed=99985 randomSeed=0 shuffleOrder=true timerJitterMs=4 ...
  ↓ shrunk  probe  2  seed 99985 → 0
  ↓ shrunk  probe  4  drop timerJitterMs
  ↓ shrunk  probe  6  drop clockOffsetMs
  ↓ shrunk  probe  8  drop fetchLatencyMs

before  ☠☠█☠███☠☠█☠☠  7 in 12  random chaos: the ghost
after   ☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠☠  30 in 30 possession seed: the bug

✗ POSSESSED: the seed fails 30 of 30 runs (E-1 met)

3/4  exorcise --dry-run: replaying a recorded exorcism, no credits spent

CHECK  RULE                            RESULT
E-1    seed reproduces before the fix  ✓ pass
E-2    seed passes after the fix       ✓ pass
E-3    500 chaos seeds + full suite    ✓ pass
E-4    test not weakened               ✓ pass
E-5    only autopsy files touched      ✓ pass
E-6    regression test pins the seed   ✓ pass

seed failure rate  30/30 (100.0%) → 0/30 (0.0%)
✓ EXORCISED: all six seals hold

4/4  report: the séance record
✓ wrote report\index.html (203 KB, one file, no network)
Open report\index.html in a browser.
```

The scan rates vary from run to run (the flakes are random). The replayed exorcism in step 3 is a real recorded run of `poltergeist exorcise` with the headless Kiro agent (see `docs/runs/`), replayed without a Kiro call (the report says "demo data"). Three of the six ghosts have one: order dependence, time of day, timer race. If the most haunted test has none, the demo possesses the most haunted one that does.

## Commands

| Command | What it does |
|---|---|
| `poltergeist scan [--root .] [--runs 30]` | Runs the suite N times under random chaos seeds. Prints a failure rate and flicker strip per test. Writes `.poltergeist/scan.json`. |
| `poltergeist possess --from-scan` or `--file <f> -t <name>` | Searches and shrinks to a possession seed. Writes `possession.json` and `autopsy.md` under `.poltergeist/possessions/<slug>/`. |
| `poltergeist replay <possession.json>` | Re-runs a seed 30 times. |
| `poltergeist exorcise <possession dir> [--dry-run]` | Calls the Kiro agent, verifies, writes `exorcism.patch` and `exorcism.json`. `--dry-run` replays a stored one. |
| `poltergeist verify <possession dir> --workdir <dir>` | Runs E-1..E-6 on a fix you made by hand. |
| `poltergeist report [--demo] [--site]` | Writes `report/index.html` (or `site/index.html`, the landing page). |
| `poltergeist demo [--runs 12]` | The one-minute path above. |
| `poltergeist init` | Copies the exorcist agent and the weakening fence into `./.kiro`. |
| `poltergeist fence` | The check behind the weakening-fence hook. |

Every command takes `--help`; `poltergeist --version` prints the version. Chaos runs go to up to four background processes that each keep a Vitest instance warm (about one test file per second each). Set `POLTERGEIST_ENGINE=process` to start a fresh Vitest process for every run instead (slower).

## On your own repo

Needs Vitest and [Kiro CLI](https://kiro.dev) for the exorcism step.

```
kiro-cli powers install ./power     # the Kiro Power: skill, steering, canon
npx poltergeist init                # registers the exorcist agent in ./.kiro
npx poltergeist scan --root . --runs 30
npx poltergeist possess --root . --from-scan
npx poltergeist exorcise .poltergeist/possessions/<slug>
```

Remove the Power with `kiro-cli powers uninstall poltergeist`. Kiro does not register agents from an installed Power, which is why `init` copies the agent into the workspace.

### The Kiro Power

`power/` follows the Agent Plugins format that Kiro Powers use:

```
power/
  plugin.json                 manifest (name, version, keywords)
  skills/exorcise/SKILL.md    the scan, possess, exorcise, report procedure
  dev.kiro/
    INSTRUCTIONS.md           overview shown on activation
    steering/                 product.md, tech.md, exorcism-canon.md
    agents/exorcist.*         the headless agent, canon included in its prompt
    hooks/                    weakening-fence.json, report-regen.json
```

### How the Kiro agent is called

For each attempt (up to 4), `poltergeist exorcise` creates a git worktree on a new branch and runs:

```
kiro-cli chat --no-interactive --agent exorcist --trust-tools=fs_read,fs_write,execute_bash "<possession.json, autopsy.md, the canon, and why the last attempt was rejected>"
```

The agent proposes a fix. `verify.ts` then runs the canon in plain code. If a check fails, its name and evidence go back to the agent. After 4 rejections the answer is "ghost too strong". Code never leaves your machine: Kiro runs locally under your account. The `POLTERGEIST_EXORCISM` variable is set for the agent, which switches on the weakening-fence hook.

### Hooks

Real Kiro hook files live in `.kiro/hooks/` (summary in `.kiro/hooks/README.md`): verify on save for `src/chaos` and `src/exorcist`, canon sync, the weakening fence (a `PreToolUse` hook that denies a write that removes or loosens an `expect()` or adds a skip, retry or longer timeout), and report regeneration.

## The exorcism canon

No fix ships unless all of these hold. The agent proposes; deterministic code accepts or rejects.

- **E-1** the possession seed reproduces the failure in at least 29 of 30 runs before the fix.
- **E-2** after the fix, the seed passes 30 of 30 runs.
- **E-3** after the fix, 500 random chaos seeds pass, and the full original suite passes.
- **E-4** the fix does not weaken the test: no deleted or loosened assertions, no added skip or retry, no longer timeouts.
- **E-5** the fix only touches files named in the autopsy, plus the new regression test.
- **E-6** the regression test pins the possession seed and runs in under 2 seconds.

## Casebook: the six ghosts of `haunted-demo`

| # | Ghost | Test | Root cause | Fix |
|---|---|---|---|---|
| 1 | Order dependence | `catalog > prices a vip seat` | Relies on module state that another test fills. Fails when it runs first. | Load the catalog in `beforeEach`. |
| 2 | Time of day | `offers a valid next slot` | `getHours() + 1` has no wrap, so 23:xx returns `"24:00"`. | `(hour + 1) % 24`, inject the clock. |
| 3 | Unseeded random | `gives 20 bookings unique ids` | Ids come from 1000 values, so 20 collide about 17% of the time. | `crypto.randomUUID()` or a counter. |
| 4 | Timer race | `captures payment before sending the receipt` | The receipt fires at a fixed 10 ms while payment takes 5 to 11 ms. | Await the capture, then send the receipt. |
| 5 | Shared-state leak | `shared cart > starts empty` | A singleton cart that no test resets. | Reset the cart in `beforeEach`. |
| 6 | Network latency | `reads seat availability` | The fake service answers in 0 to 50 ms, the client times out at 42 ms. | Raise the timeout, make the fake latency deterministic. |

Details are in `haunted-demo/FLAKES.md`. The app code and its flaky tests stay as they are: they are the ghosts.

## Development

```
npm test           # self-tests (a few minutes; they start nested Vitest runs)
npx tsc --noEmit
npm run pages      # rebuild report/index.html and site/index.html from the bundled demo data
npm run screens    # Playwright design gate, screenshots in docs/screens/
```

## License

MIT. No tests were harmed.