// Design quality gate: screenshots, console errors, layout shift, overflow, contrast and hero FPS for both pages.
// Usage: npm run screens   (build the pages first with `npm run pages`)
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright";

const PAGES = { report: "report/index.html", site: "site/index.html" } as const;
const VIEWPORTS = [{ name: "1440", width: 1440, height: 900 }, { name: "390", width: 390, height: 844 }];
const OUT = path.join("docs", "screens");
/** Runs inside the page. Kept as plain JS so tsx does not inject helpers the browser lacks. */
const CONTRAST = readFileSync(path.join("scripts", "contrast.js"), "utf8");

async function scrollThrough(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const report: Record<string, unknown> = {};
  for (const [name, file] of Object.entries(PAGES)) {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors: string[] = [];
      const requests: string[] = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => { if (!r.url().startsWith("file:") && !r.url().startsWith("data:")) requests.push(r.url()); });
      await page.addInitScript(() => {
        (window as unknown as { __cls: number }).__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean; sources: Array<{ node?: Element }> }>) {
            if (e.hadRecentInput) continue;
            (window as unknown as { __cls: number }).__cls += e.value;
            ((window as unknown as { __shifts: string[] }).__shifts ??= []).push(...e.sources.map((s) => `${s.node?.nodeName}.${(s.node as HTMLElement | undefined)?.className}`));
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(pathToFileURL(path.resolve(file)).href);
      const key = `${name}-${vp.name}`;
      await page.waitForTimeout(600);
      const before = await page.evaluate(() => (window as unknown as { __ghost: { frames: number } }).__ghost.frames);
      await page.waitForTimeout(3000);
      const after = await page.evaluate(() => (window as unknown as { __ghost: { frames: number } }).__ghost.frames);
      // Six frames across the first three seconds of the sequence, then the settled state. Rendered at exact times, not wall-clock.
      const hero = page.locator(".hero");
      for (const [i, t] of [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 6.0].entries()) {
        await page.evaluate((at) => (window as unknown as { __ghost: { seek(t: number): void } }).__ghost.seek(at), t);
        await page.waitForTimeout(120);
        await page.screenshot({ path: path.join(OUT, `${key}-hero-frame-${i + 1}-t${t.toFixed(1)}.png`) });
      }
      await hero.screenshot({ path: path.join(OUT, `${key}-hero-alone.png`) });      await scrollThrough(page);
      await page.screenshot({ path: path.join(OUT, `${key}-full.png`), fullPage: true });
      const m = await page.evaluate(() => ({
        cls: (window as unknown as { __cls: number }).__cls,
        shifted: (window as unknown as { __shifts?: string[] }).__shifts ?? [],
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        landmarks: ["header", "nav", "main", "footer"].filter((t) => !document.querySelector(t)),
        canvasLabel: document.getElementById("ghost")?.getAttribute("aria-label"),
      }));
      const contrast = await page.evaluate(CONTRAST);
      report[key] = { fps: Number(((after - before) / 3).toFixed(1)), ...m, errors, externalRequests: requests, lowContrast: contrast };
      await context.close();
    }
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
