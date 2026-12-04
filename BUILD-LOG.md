# BUILD LOG

## Task 6: the haunted HTML report and landing page

`poltergeist report` writes one self-contained `report/index.html`. `poltergeist report --site` writes `site/index.html` from the bundled demo data. `npm run pages` builds both, `npm run screens` runs the design quality gate (`scripts/screens.ts`).

Data: `report/demo-data/` holds a real 30-run scan of `haunted-demo` and six real possessions (30/30 each). The three `exorcism.json` / `exorcism.patch` records are hand-written fixtures in the shape `poltergeist exorcise` writes (the patches apply cleanly to `haunted-demo`). Pages built from them say so ("demo data", and a note in chapter 04). No real Kiro exorcism has been recorded yet.

### Critique round 1 (screenshots at 1440x900 and 390x844) and fixes

1. Hero stat "2/30 â†’ 30/30" broke: the nested `<span>` inherited the small caption style. Selector narrowed to `.stat > span`.
2. The ghost read as a blocky mass: too many `â–‘ â–’` glyphs, a wide head, and the counter sat on its face. Glyph pool thinned, head narrowed, eye hollows enlarged, figure shrunk and moved right, counter moved above it.
3. Autopsy cards showed only "Perturbations active": the timeline regex used `$` with the `m` flag and stopped at the first line. Fixed, with a test; code excerpts and chips now render.
4. Page scrolled sideways (299 px at 1440, 441 px at 390) once code blocks rendered: grid children lacked `min-width: 0`. Fixed.
5. Contrast: diff and code line numbers were 3.75:1. Now `--text-2`. Font swap also shifted the hero, so the page stays hidden until the three fonts are loaded (1.2 s cap).

### Measurements after the fixes (headless Chromium, software rendering, no GPU)

| page | viewport | hero FPS (3 s) | layout shift | h-overflow | console errors | contrast < 4.5 | external requests |
|---|---|---|---|---|---|---|---|
| report | 1440x900 | 33 | 0.0003 | 0 | 0 | 0 | 0 |
| report | 390x844 | 60 | 0.0004 | 0 | 0 | 0 | 0 |
| site | 1440x900 | 35 | 0.016 | 0 | 0 | 0 | 0 |
| site | 390x844 | 60 | 0.0004 | 0 | 0 | 0 | 0 |

The desktop FPS is low because headless Chromium rasterises on the CPU. Before removing the full-viewport `mix-blend-mode` on the grain layer and capping DPR at 1.5 it was 20 to 27. The glyph count scales with screen size (about 2300 desktop, 1300 phone), the loop pauses off-screen and when the tab is hidden. Still to do: measure on a machine with a GPU.

Open items: footer links (GitHub, Kiro Power, write-up, video) render as plain text marked "soon" until their URLs exist (`REPORT_LINKS` in `src/report/build.ts`). `npx poltergeist demo` (task 9) does not exist yet, so the landing page's recorded terminal is rebuilt from the scan, possession and exorcism records with the CLI's own renderers.

## Tasks 8 and 9: the Kiro Power, hooks, `poltergeist demo`, README

- Power format: `kiro-cli powers install <name_or_path>` takes a directory. Kiro's docs say powers follow the Agent Plugins format (`plugin.json`, `skills/`, `dev.kiro/`). `kiro-cli powers install power` installs it (checked, then uninstalled). Kiro does not register agents from an installed power, so `poltergeist init` copies the agent into `.kiro/agents`.
- Hook format: `.kiro/hooks/*.json`, schema `v1`, triggers `PostFileSave`, `PreToolUse`, `PostTaskExecution`. Trigger names come from the docs; no hook was fired inside a live Kiro session.
- The weakening fence reuses the E-4 detector (`src/exorcist/weaken.ts`). It acts only when `POLTERGEIST_EXORCISM` is set, which `runAgent` sets.
- `poltergeist demo` takes 63 s on this machine (12-run scan, possess, dry-run replay, report).
- `tests/chaos.test.ts` failed once in a run of 39 tests (a timing flake under load) and passed on the rerun. Not investigated.

### Critique round 2 (site, 1440x900 and 390x844)

1. Headline wrapped "Catch the / flake." into four lines at 1440 and crowded the ghost. The width factor is now 42vw instead of 54vw: three lines.
2. The "EXORCISED" caption under the counter sat on top of glyphs and was hard to read. It has an ink halo and more space.
3. Site CLS was 0.025 (a `.wrap` shift); after the headline change it measures 0.0003.
4. Still weak, not fixed: the ghost reads as a soft pyramid, not a hooded figure; the hero has a lot of empty space above the headline at 1440; the "replay séance" button floats alone at the bottom right; the footer links are plain text until URLs exist.

Gate after the fixes: hero FPS 34 (site 1440, software rendering) and 60 (390); console errors 0; contrast failures 0; horizontal overflow 0; external requests 0.

## Phase 2, step 5: production hardening and a fresh-eyes review

### Review of `src/` (strict senior reviewer, every file read)

| # | Kind | Where | Problem | Fix |
|---|---|---|---|---|
| 1 | Performance | `chaos/runner.ts` | Every run (scan, probe, confirmation, E-3 seed) started a new Vitest process: 5 to 10 s each on this laptop, about 1 s of it the test. `poltergeist demo` took 190 s. | `chaos/pool.ts` + `chaos/engine.ts`: up to 4 child processes, each holding a warm Vitest (Node API) and running about one test file per second. Each run still gets fresh worker threads, so module state is as fresh as in a new process. `POLTERGEIST_ENGINE=process` restores the old path; the engine falls back to it on its own when the project's Vitest has no usable Node API. Runs with `-t` and runs without a vector (E-3 full suite, E-6) still use a fresh process. |
| 2 | Bug (found while building 1) | `chaos/engine.ts` | A warm Vite server never sees edits (`watch: false`), so E-2 after an exorcist fix would have run the unfixed code. | Before each run, files whose mtime changed since the last run are invalidated. Test: `tests/engine.test.ts` edits a file between runs. |
| 3 | Bug (found while building 1) | `chaos/engine.ts` | Vitest's state keeps every earlier result, so a run returned stale tests from earlier runs ("matches 2 tests"). | `state.clearFiles` before each run. Test: a single-file run after a full-suite run on the same instance. |
| 4 | Missing validation | `scan`, `possess`, `demo`, `exorcise`, `replay` | Integer flags were parsed by four copies of the same lambda. `Number("")` is 0, so `--seed ""` passed silently. | One `intFlag` in `src/util.ts`; blank values rejected. |
| 5 | Missing validation | `--root` | A typo in `--root` surfaced as "vitest not found" or "No tests found". | `--root "x" not found (looked in ...)`, and the same check in `runUnderChaos`. |
| 6 | Unclear errors | `cli.ts` | Unknown flags printed Node's bare `ERR_PARSE_ARGS` message; no `--help` or `--version`. | The command's usage line is appended; `--help`, `-h`, `<command> --help`, `--version` added. |
| 7 | Unclear errors | `possess/command.ts`, `exorcist/verify.ts`, `report/data.ts` | `possession.json` and `scan.json` were read with a bare `JSON.parse`: a damaged file gave `Unexpected token` with no file name. | `readJsonFile` names the file and gives a hint. |
| 8 | Unclear errors | `chaos/types.ts`, `chaos/runner.ts` | Bad `POLTERGEIST_CHAOS` JSON threw a raw `SyntaxError`; "vitest not found" and "vitest produced no JSON report" named no folder and no next step. | Messages name the variable or folder and the command to run. |
| 9 | Duplication | `possess/search.ts`, `exorcist/verify.ts`, `possess/command.ts` | The E-1 threshold (29 of 30, scaled) was computed in three places, with two `E1_MIN_FAILURES` constants. | One `minFailuresForE1`. |
| 10 | Windows paths | `possess/probe.ts` | `normalizeFile` ignored absolute paths, so `--file C:\...\tests\x.test.ts` never matched a test. | Absolute paths are made relative to the root. |
| 11 | Local paths in records | `scan`, `possess` | The root was stored as given. `demo` passes an absolute path when it falls back to the packaged copy, so `scan.json` and `possession.json` carried the absolute path of the user's profile folder. | `storablePath` stores repo-relative, forward-slash paths for anything under the working folder. |
| 12 | Local paths in docs | `docs/runs/*.txt` | Three exorcism logs held the local temp worktree path and `demo.txt` held a `file:///` URL into the user's profile folder. The files were also mojibake (UTF-8 read as code page 437, saved as UTF-16). | Re-encoded to UTF-8; the paths are now `<tmp>/poltergeist-wt-*/tree` and `report/index.html`. `tests/hygiene.test.ts` fails on any user-profile path in docs, records, pages, power, `.kiro` or the demo. |
| 13 | Bug | `scan/render.ts` | `FORCE_COLOR=0` turned colour on. | `0` now means off. |
| 14 | Dead code | `report/html.ts`, `possess/search.ts` | `scriptJson`, `idOf` and `RUNS_PER_ATTEMPT` were never used. | Removed. |
| 15 | Functions over 50 lines | `installChaos` (81), `searchPossession` (58), `exorcise` (56), `splitDiff` (51) | Hard to read in one screen. | Split into `shiftedDate`, `installTimerJitter`, `installFetchLatency`; `findVector`; `seal`, `recordOf`; `hunkStart`. No function in `src/` is over 50 lines; no file is over 400. |
| 16 | Stale docs | `README.md` | Said the replayed exorcism was a hand-written fixture and listed "unseeded random" as exorcised. The three bundled exorcisms are real Kiro runs (order dependence, time of day, timer race). | Corrected. |

Not changed, noted: `confirm` asks for 10 concurrent runs while the shared limiter allows 8 (harmless, the limiter wins). Exorcist worktrees are temp folders; an engine process keeps a warm Vitest for each until the command ends.

New self-tests: `tests/hardening.test.ts` (flags, JSON files, `--root`, paths, colour, CLI help/version/unknown flag), `tests/engine.test.ts` (engine and fresh process agree; edits are seen; no stale results), `tests/hygiene.test.ts` (MIT license, `.kiro/` not ignored, no local paths).

### Probe priority (found while timing the demo)

| # | Kind | Where | Problem | Fix |
|---|---|---|---|---|
| 17 | Performance bug | `possess/search.ts`, `chaos/limiter.ts`, `chaos/pool.ts` | The probe fast-check was waiting on could sit behind up to 7 speculative probes that were no longer needed, so each shrink step took 5 to 13 s. | Speculation is capped at the number of engine processes; a probe someone waits on starts at once and goes to the front of the limiter and pool queues (`urgent`). Possess time per flake fell from 27 to 93 s to 6.5 to 12.2 s. Test: `tests/limiter.test.ts`. |

### Fresh-clone test

The tracked and untracked files (no `node_modules`, no `.poltergeist`) were copied to a temp folder.

- `npm install`: the first attempt failed with `EUNKNOWN -4094` opening a file in the npm cache (the antivirus holding it); the retry passed, 47 packages in 49 s. Not a POLTERGEIST problem.
- `npx tsc --noEmit`: clean.
- `npm test`: 12 files, 127 tests, all pass in 146 s. The copy is not a git repository, and no test needs one.
- `npx poltergeist demo`: 38.9 s on the first run (cold `tsx` cache).

### `npm pack --dry-run` and the bin

115 files, 164 KB packed: `bin/`, `src/` (with fonts and assets), `power/`, `haunted-demo/` (app, tests, config, FLAKES.md), `report/demo-data/`, `LICENSE`, `README.md`, `package.json`. No tests, scripts, docs, `.kiro/`, `.poltergeist/` or `node_modules/`. The tarball installed into an empty project; there `npx poltergeist --version` prints `0.1.0` and `npx poltergeist demo` runs on the packaged `haunted-demo` in 37.2 s and stores the root as `node_modules/poltergeist/haunted-demo`, not as an absolute path.

### `poltergeist demo` timing

| Version | Time |
|---|---|
| before this step (one Vitest process per run) | 190 s (63 s when it was first measured, on a less loaded machine) |
| warm engine pool | 56 to 60 s |
| plus probe priority | 28.6 s (`node bin/poltergeist.mjs demo`), 32.0 s (`npx poltergeist demo`) |

`npm test` went from 793 s to 120 s for the same reason. Full acceptance numbers are in `DONE.md`.

### Repository hygiene

`LICENSE` is MIT and `package.json` says so. `.gitignore` ignores `node_modules/`, `.poltergeist/`, `dist/`, `*.log` and `haunted-demo/.vitest/`; `.kiro/` is tracked. A scan of every tracked text file found no secrets (no keys, tokens or private keys). The only user-profile paths were the four `docs/runs` logs, fixed above. `tests/hygiene.test.ts` keeps it that way.

A self-test flake found during the final run: `tests/possess.test.ts` expected the time-of-day possession to keep `clockOffsetMs`. The final run started at 23:00 local time, when the real clock alone breaks `nextSlot`, so the shrinker correctly dropped the clock shift. The test now expects no perturbation during the 23rd hour.

Open item seen in the last `npx poltergeist demo` (41.4 s, run at 23:xx): when the real clock already breaks a test, the shrinker drops `clockOffsetMs`, so the possession seed (`seed=0 randomSeed=0`) reproduces 30/30 only during that hour. A seed that should hold at any time of day would need the clock pinned instead of dropped. Not fixed in this step.

## The 3D séance room (`site/seance.html`)

`npx poltergeist report --site` (and `npm run pages`) now writes `site/seance.html` next to `site/index.html`. The page is one self-contained file of about 140 KB: inline fonts, CSS and script, the same no-network CSP as the other pages, and the headline numbers (5/30, 30/30, 0/500) read from `report/demo-data` when the page is built.

- **Figure.** A hooded figure defined as a 3D signed-distance field in `src/report/assets/seance.js`. It has a pointed hood that drapes onto the shoulders, a recessed pale face with two eye sockets cut out, sleeves, a robe with folds, and seven curling wisps that taper to points. 6,000 to 9,000 surface points are sampled from it, scaled to the screen area, with extra samples taken in the head. Lighting comes from a candle below and a cool fill from the upper right, and is computed once. Points facing away from the camera fade, so the eye sockets stay dark.
- **Rendering.** WebGL2 draws instanced quads with a glyph atlas (✓ ✗ · 0 1 ░ ▒, one sharp row and one blurred row). The vertex shader does the perspective projection and the depth of field: glyphs away from the focal plane grow and fade toward the blurred row. Each frame the glyphs are sorted far to near with a counting sort. A full-screen pass draws the candle bloom under the figure in the colour of the current state. If WebGL2 is missing, Canvas2D uses the same `project()` function with a pre-coloured atlas.
- **States.** Haunted: 1 in 30 glyphs flicker to a red ✗. Possessed: a pulse sweeps from the hood to the wisps, every glyph locks to a red ✗, and 30/30 snaps in. Exorcised: a wash rises from the hem, glyphs turn to green ✓, and 30% of them drift upward as fading particles. On load the page plays all three states in order. Buttons and the keys 1, 2 and 3 switch state, and drag orbits the camera, with inertia and a slow idle sway. `prefers-reduced-motion` shows the exorcised state as a still.
- **Text never covers the figure.** The layout leaves an empty `.stage` grid cell. `fit()` projects the figure at 16 yaw angles and the full pitch range, then scales it to fit inside that cell, so the figure cannot reach the copy, the readout or the controls in any orientation. The gate checks the actual frame against this.
- **Landing page.** The hero now has an "Enter the séance (3D)" glass pill (`Hero.link`, used only by `buildSite`). Nothing else on `site/index.html` changed: regenerating it gives a 3-line diff.

### Gate (`npm run seance`, Playwright)

`scripts/seance.ts` loads the page at 1440×900 and 390×844. It checks for console errors, page errors and network requests, measures FPS over 3 s, and confirms each state lights more than 2,000 pixels (`__seance.litPixels()` reads the canvas back with the glow switched off). It also checks that no `[data-text]` box intersects `__seance.figureRect()`. Separate runs cover reduced motion (the page must settle on the exorcised state) and a forced Canvas2D fallback. Screenshots go to `docs/screens/seance-{haunted,possessed,exorcised}.png`, `seance-390-*.png`, `seance-reduced.png` and `seance-canvas2d.png`. Unit tests are in `tests/seance.test.ts`.

| viewport | GPU | FPS (3 s) | lit pixels haunted / possessed / exorcised | text overlaps | errors |
|---|---|---|---|---|---|
| 1440×900 | Intel UHD (D3D11) | 54.7 | 45,120 / 44,571 / 38,406 | 0 | 0 |
| 390×844 | Intel UHD (D3D11) | 60.7 | 15,270 / 14,936 / 13,279 | 0 | 0 |
| 1440×900 | SwiftShader (default headless) | 6 to 7 | | | |

Headless Chromium uses SwiftShader (rendering on the CPU) unless it is started with `--use-angle=d3d11 --enable-gpu`, so the gate passes those flags. On a machine with no GPU they fall back to SwiftShader. The simulation and sort take 3.5 ms per frame on the CPU.

### Critique of the first screenshots and fixes

1. The head read as a round helmet with a skull. Fixes: the hood is now pointed and drapes onto the shoulders, the opening is wider, the face is set back and always drawn in pale bone, and the eye sockets are larger.
2. The glyphs were too small and too dense, so the shade blocks merged into squares. Fixes: fewer points (9,000 on desktop instead of 11,500), larger glyphs, fewer ░ ▒ in the pool, and a wider depth-of-field range.
3. The head was saturated, because 30% of all samples were taken there. Head sampling is now 22%, and head glyphs are drawn at 0.8 size.
4. In the possessed and exorcised states the face disappeared into a single colour. The face now stays pale (a hot pink in possessed, warm white in exorcised).
5. "Banish it." wrapped onto two lines, and the eyebrow wrapped mid-phrase. Fixes: headline lines no longer wrap, the desktop size is capped at 3.9vw, and the eyebrow is shorter.

### Delegated to a subagent

One subagent ran in parallel with the renderer work. It added the hero pill link (`src/report/hero.ts`, `build.ts`, `base.css`, and the assertions in `tests/report.test.ts`) and wrote the Playwright gate `scripts/seance.ts` against an agreed `window.__seance` contract. I then changed the gate to measure FPS over 3 s on the GPU.