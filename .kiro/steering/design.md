---
inclusion: always
---

# POLTERGEIST design canon (report, landing page, terminal output, video frames)

Bar: this must look like it came from a top motion-design studio, not a hackathon. Benchmarks (described here; images may be added in docs/design-refs/):
- OX hero: dark cinematic hero where a human silhouette is rendered as a field of glowing ASCII glyphs with a warm bloom; huge mono display headline with one word dimmed; glass pill nav; a quiet right-hand column of big stats.
- Cinematic gallery (Pour the Gold, Deep Frost, Altitude Home): one hero object owns the screen, huge confident type, generous negative space, real light and depth, tiny precise UI chrome.
Our output must be BETTER than these. A default Tailwind template, a dashboard kit, or a cartoon Halloween page is a failed task even if tests pass.

## Concept: "The Séance Record"
The product proves a ghost exists, traps it, and banishes it. The page is that séance's case file: dark, candlelit, forensic. Elegant, never cheesy: no pumpkins, cartoon ghosts, dripping fonts or neon slime.

## Signature moment (hero, first 3 seconds)
Full-bleed <canvas>: a ghost silhouette made of thousands of test-output glyphs (✓ ✗ · = ≠ 0 1 ░ ▒ ⟳ ●), sampled from a procedural signed-distance shape (hooded figure or drifting sheet) computed in code, no image asset.
1. Haunted: glyphs flicker; about 1 in 30 turns red ✗.
2. Possessed: a pulse runs through the figure; every glyph locks to red ✗; a "30/30" counter snaps in.
3. Exorcised: glyphs turn ✓ (calm green/amber) and drift upward into particles; headline settles.
Warm radial bloom behind the figure, film grain, slow pointer parallax, DPR-aware. 60 fps on a mid laptop (scale glyph count to screen, pause off-screen). prefers-reduced-motion: render the final exorcised state as a still.

## Tokens
--ink-0 #07080c, --ink-1 #0d1018, --ink-2 #151a26, hairline rgba(255,255,255,.08); --candle #ffb547 (primary), --ember #ff6a3d, --spectral #8fe7ff (sparingly); --haunt #ff4d5e (fail), --calm #9cf2b4 (pass); --text #ecebe6, --text-2 #a7a59c, --text-3 #6d6b64. Background: deep ink, two soft radial glows (candle low-left, spectral top-right), 3% animated grain.

## Type (self-hosted, base64 woff2 inlined, no CDN)
Display: Geist Mono or JetBrains Mono (@fontsource), 72–128px desktop, tracking -0.03em, line-height .95, one word dimmed with a gradient ("Then proves it's gone."). Accent: Instrument Serif italic, at most one word per section. Body: Geist or Inter 16–18px, line-height 1.6, max 64ch. Tabular figures for numbers.

## Layout
- Nav: 3-glyph ghost logo mark; centre glass pills (backdrop-filter blur 14px, 1px hairline, radius 999px); right a solid "Run the demo" pill.
- Hero: headline left, canvas centre, right stat column with REAL numbers from .poltergeist/*.json: "1/30 → 30/30", "6/6 ghosts possessed", "0 tests weakened".
- Chapters, each full-viewport with a numbered serif eyebrow (01 Detect, 02 Possess, 03 Autopsy, 04 Exorcise, 05 Proof):
  1. Flicker strips: 30 cells per test, revealed on scroll: flicker, then all red, then all green.
  2. Possession seed card: evidence card with slight 3D tilt on hover, shrunk ChaosVector as key/value pairs, copy-seed button, a glyph sigil generated from the seed hash.
  3. Autopsy timeline: vertical; which perturbation hit which line and broke which assertion; code excerpt with line highlight.
  4. Exorcism diff: real unified diff, split view; E-1..E-6 seals stamp in one by one (wax-seal micro-animation).
  5. Before/after: huge "3.3% → 0.0%" and a 1,000-run proof bar.
- Try it: terminal block `npx poltergeist demo` with copy button, typing animation, real recorded output.
- Built with Kiro: specs, steering, hooks, headless exorcist agent, Power, as a clean 5-up grid with line icons.
- Footer, designed: big wordmark, links (GitHub, Kiro Power, write-up, video), "No tests were harmed", MIT.

## Motion
Transform/opacity only; cubic-bezier(.2,.8,.2,1), 400–900ms, stagger 40–60ms; IntersectionObserver reveals, no scroll-jacking. Buttons lift 1px with glow; copy morphs to a check; cards tilt max 6°. Vanilla JS/CSS, everything inlined, works offline.

## Deliverables
- report/index.html: per-run séance record from `poltergeist report`.
- site/index.html: public landing page, same system, real data from the bundled haunted-demo run, hero canvas; static-deployable.
- Fully responsive: at 390px no horizontal scroll, 16px gutters, canvas scales, stat column moves under the headline.

## Quality gate (before calling the task done)
1. Playwright (devDependency) screenshots of both pages at 1440×900 and 390×844 into docs/screens/.
2. Critique them against the benchmarks: write 5 concrete weaknesses in BUILD-LOG.md, fix them, re-screenshot.
3. No console errors, no layout shift on load, contrast ≥ 4.5:1, visible focus rings, semantic landmarks, aria-label on the canvas ("Animated ghost made of test results").
4. Measure hero FPS over 3 s in headless Chromium; record it in BUILD-LOG.md.

## Terminal output (same canon)
Candle/haunt colours via ANSI 256, box-drawing headers, aligned columns, flicker strip with █ and ☠ on failures, one bold verdict line.
