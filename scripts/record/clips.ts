// Renders page clips frame by frame on a virtual clock, so every run gives the same frames at a true 60 fps.
// Playwright's clock drives Date, timers and requestAnimationFrame; CSS animations and transitions are paused and seeked
// to the same virtual time; Math.random is seeded. Each frame is a CDP JPEG screenshot piped into ffmpeg.
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { findFfmpeg, startEncoder } from "./ffmpeg.js";
import { pathSeconds, scrollAt, scrollStops, type Section } from "./path.js";

export const FPS = 60;
export const SIZE = { width: 1920, height: 1080 };
const KBPS = 6000;
const START = new Date("2026-10-31T21:00:00Z");
export const MAX_BYTES = 50 * 1024 * 1024;

export interface Clip { name: string; page: string; seconds?: number }
export const CLIPS: Clip[] = [
  { name: "site-hero", page: "site/index.html", seconds: 12 },
  { name: "site-scroll", page: "site/index.html" },
  { name: "report", page: "report/index.html" },
];

/** Runs in the page before its own scripts: a seeded Math.random and a virtual timeline for CSS animations. */
function virtualTime(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const born = new WeakMap<Animation, number>();
  let now = 0;
  (window as unknown as { __recordTick(ms: number): void }).__recordTick = (ms) => {
    now += ms;
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, now);
      a.pause();
      a.currentTime = now - born.get(a)!;
    }
  };
}

/** The scroll stops for a page: its top-level sections, or the whole page when it has none. */
async function stopsFor(page: Page): Promise<number[]> {
  const { sections, viewport, max } = await page.evaluate(() => {
    const els = [...document.querySelectorAll("main > section, main > article, body > section")];
    const list = els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, height: r.height }; });
    return { sections: list as Section[], viewport: innerHeight, max: document.documentElement.scrollHeight - innerHeight };
  });
  return scrollStops(sections, viewport, max);
}

async function recordClip(browser: Browser, ffmpeg: string, clip: Clip, outDir: string, log: (l: string) => void): Promise<string> {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1, reducedMotion: "no-preference" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: START });
  await page.clock.pauseAt(new Date(START.getTime() + 1000));
  await page.addInitScript(virtualTime, 0x5ea9ce);
  await page.goto(pathToFileURL(path.resolve(clip.page)).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  const stops = clip.seconds === undefined ? await stopsFor(page) : [0];
  const seconds = clip.seconds ?? pathSeconds(stops);
  const frames = Math.round(seconds * FPS);
  const out = path.join(outDir, `${clip.name}.webm`);
  const cdp = await context.newCDPSession(page);
  const encoder = startEncoder(ffmpeg, FPS, KBPS, out);
  const step = 1000 / FPS;
  const started = Date.now();
  try {
    for (let f = 0; f < frames; f++) {
      await page.clock.runFor(step);
      const y = scrollAt(stops, f / FPS);
      await page.evaluate(([top, ms]) => {
        window.scrollTo({ top, behavior: "instant" });
        (window as unknown as { __recordTick(ms: number): void }).__recordTick(ms);
      }, [y, step] as const);
      const { data } = (await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 88, optimizeForSpeed: true })) as { data: string };
      await encoder.write(Buffer.from(data, "base64"));
      if (f % (FPS * 5) === 0) log(`${clip.name}: frame ${f}/${frames}`);
    }
  } finally {
    await encoder.finish();
    await context.close();
  }
  if (errors.length) throw new Error(`${clip.page} threw while recording ${clip.name}: ${errors.join("; ")}`);
  const bytes = statSync(out).size;
  if (bytes === 0) throw new Error(`${out} is empty`);
  if (bytes > MAX_BYTES) throw new Error(`${out} is ${(bytes / 1048576).toFixed(1)} MB, over the 50 MB limit; lower KBPS in scripts/record/clips.ts`);
  log(`wrote ${out} (${seconds.toFixed(1)} s, ${frames} frames at ${FPS} fps, ${(bytes / 1048576).toFixed(1)} MB, ${((Date.now() - started) / 1000).toFixed(0)} s to render)`);
  return out;
}

/** Records the clips in parallel, one browser context each. */
export async function recordClips(clips: Clip[], outDir: string, log: (l: string) => void = console.log): Promise<string[]> {
  mkdirSync(outDir, { recursive: true });
  const ffmpeg = findFfmpeg();
  const browser = await chromium.launch();
  try {
    return await Promise.all(clips.map((c) => recordClip(browser, ffmpeg, c, outDir, log)));
  } finally {
    await browser.close();
  }
}
