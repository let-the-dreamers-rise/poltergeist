# BUILD LOG

## Task 6: the haunted HTML report and landing page

`poltergeist report` writes one self-contained `report/index.html`. `poltergeist report --site` writes `site/index.html` from the bundled demo data. `npm run pages` builds both, `npm run screens` runs the design quality gate (`scripts/screens.ts`).

Data: `report/demo-data/` holds a real 30-run scan of `haunted-demo` and six real possessions (30/30 each). The three `exorcism.json` / `exorcism.patch` records are hand-written fixtures in the shape `poltergeist exorcise` writes (the patches apply cleanly to `haunted-demo`). Pages built from them say so ("demo data", and a note in chapter 04). No real Kiro exorcism has been recorded yet.

### Critique round 1 (screenshots at 1440x900 and 390x844) and fixes

1. Hero stat "2/30 → 30/30" broke: the nested `<span>` inherited the small caption style. Selector narrowed to `.stat > span`.
2. The ghost read as a blocky mass: too many `░ ▒` glyphs, a wide head, and the counter sat on its face. Glyph pool thinned, head narrowed, eye hollows enlarged, figure shrunk and moved right, counter moved above it.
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
