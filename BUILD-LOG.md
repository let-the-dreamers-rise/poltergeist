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
