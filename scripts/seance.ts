// Quality gate for the 3D séance page: frames advance, every state lights the canvas, text never covers the ghost,
// reduced motion lands on the exorcised still, and the canvas2d fallback renders. Screenshots go to docs/screens/.
// Usage: npm run seance   (build the page first with `npx tsx src/cli.ts report --site`)
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright";

const FILE = path.resolve("site", "seance.html");
const OUT = path.join("docs", "screens");
const STATES = ["haunted", "possessed", "exorcised"] as const;
const MIN_LIT = 2000;
/** Plain JS so tsx cannot inject helpers the browser lacks. */
const NO_WEBGL2 = `{
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (id, ...rest) {
    return id === "webgl2" ? null : original.call(this, id, ...rest);
  };
}`;

interface Rect { x: number; y: number; w: number; h: number }
interface SeanceApi {
  frames: number;
  mode: "webgl2" | "canvas2d";
  state: 0 | 1 | 2;
  set(s: 0 | 1 | 2): void;
  seek(t: number): void;
  litPixels(): number;
  figureRect(): Rect;
}
type Win = Window & { __seance: SeanceApi };
interface Opened { page: Page; errors: string[]; close(): Promise<void> }

const failures: string[] = [];
const summary: Record<string, unknown> = {};

function check(ok: boolean, message: string): void {
  if (!ok) failures.push(message);
}

async function open(browser: Browser, options: BrowserContextOptions, init?: string): Promise<Opened> {
  const context = await browser.newContext({ deviceScaleFactor: 1, ...options });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("request", (r) => { if (!/^(file|data):/.test(r.url())) errors.push(`network: ${r.url()}`); });
  if (init) await page.addInitScript(init);
  await page.goto(pathToFileURL(FILE).href);
  await page.waitForTimeout(1500);
  return { page, errors, close: () => context.close() };
}

const frames = (page: Page) => page.evaluate(() => (window as unknown as Win).__seance.frames);
const lit = (page: Page) => page.evaluate(() => (window as unknown as Win).__seance.litPixels());
const mode = (page: Page) => page.evaluate(() => (window as unknown as Win).__seance.mode);

/** Frames per second over 3 s of autoplay. */
async function fps(page: Page): Promise<number> {
  const before = await frames(page);
  await page.waitForTimeout(3000);
  return Number((((await frames(page)) - before) / 3).toFixed(1));
}

/** The GPU the page renders on: a real one when the machine has it, else SwiftShader (CPU). */
const gpu = (page: Page) => page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
});

/** Visible [data-text] elements whose box intersects the projected ghost bounds. */
async function overlaps(page: Page): Promise<string[]> {
  const { fig, texts } = await page.evaluate(() => ({
    fig: (window as unknown as Win).__seance.figureRect(),
    texts: Array.from(document.querySelectorAll<HTMLElement>("[data-text]")).map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const visible = r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0;
      return { name: `${el.tagName.toLowerCase()}[data-text="${el.dataset.text ?? ""}"] "${(el.textContent ?? "").trim().slice(0, 40)}"`, x: r.x, y: r.y, w: r.width, h: r.height, visible };
    }),
  }));
  return texts
    .filter((t) => t.visible && t.x < fig.x + fig.w && fig.x < t.x + t.w && t.y < fig.y + fig.h && fig.y < t.y + t.h)
    .map((t) => t.name);
}

async function viewport(browser: Browser, width: number, height: number): Promise<void> {
  const key = String(width);
  const { page, errors, close } = await open(browser, { viewport: { width, height } });
  const result: Record<string, unknown> = { fps: await fps(page), gpu: await gpu(page), mode: await mode(page), lit: {}, overlaps: {} };
  check((result.fps as number) > 0, `${key}: frames did not advance over 3s`);
  const first = await lit(page);
  check(first > MIN_LIT, `${key}: autoplay litPixels ${first} <= ${MIN_LIT}`);
  for (const [s, name] of STATES.entries()) {
    await page.evaluate((st) => (window as unknown as Win).__seance.set(st as 0 | 1 | 2), s);
    await page.waitForTimeout(1800);
    const count = await lit(page);
    const hits = await overlaps(page);
    (result.lit as Record<string, number>)[name] = count;
    (result.overlaps as Record<string, string[]>)[name] = hits;
    check(count > MIN_LIT, `${key} ${name}: litPixels ${count} <= ${MIN_LIT}`);
    check(hits.length === 0, `${key} ${name}: text overlaps the figure: ${hits.join("; ")}`);
    await page.screenshot({ path: path.join(OUT, width === 1440 ? `seance-${name}.png` : `seance-${width}-${name}.png`) });
  }
  result.errors = errors;
  check(errors.length === 0, `${key}: ${errors.length} error(s): ${errors.join("; ")}`);
  summary[key] = result;
  await close();
}

async function reduced(browser: Browser): Promise<void> {
  const { page, errors, close } = await open(browser, { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const state = await page.evaluate(() => (window as unknown as Win).__seance.state);
  await page.screenshot({ path: path.join(OUT, "seance-reduced.png") });
  check(state === 2, `reduced motion: state ${state}, expected 2 (exorcised)`);
  check(errors.length === 0, `reduced motion: ${errors.join("; ")}`);
  summary.reduced = { state, errors };
  await close();
}

async function canvas2d(browser: Browser): Promise<void> {
  const { page, errors, close } = await open(browser, { viewport: { width: 1440, height: 900 } }, NO_WEBGL2);
  const m = await mode(page);
  const count = await lit(page);
  await page.screenshot({ path: path.join(OUT, "seance-canvas2d.png") });
  check(m === "canvas2d", `webgl2 disabled: mode ${m}, expected canvas2d`);
  check(count > MIN_LIT, `webgl2 disabled: litPixels ${count} <= ${MIN_LIT}`);
  check(errors.length === 0, `webgl2 disabled: ${errors.join("; ")}`);
  summary.canvas2d = { mode: m, lit: count, errors };
  await close();
}

async function main(): Promise<void> {
  if (!existsSync(FILE)) throw new Error(`${FILE} not found; run \`npx tsx src/cli.ts report --site\` first`);
  mkdirSync(OUT, { recursive: true });
  // Use the GPU when there is one; headless Chromium otherwise rasterises WebGL on the CPU and the FPS says nothing.
  const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  try {
    await viewport(browser, 1440, 900);
    await viewport(browser, 390, 844);
    await reduced(browser);
    await canvas2d(browser);
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ ...summary, failures }, null, 2));
  if (failures.length) {
    console.error(`seance gate FAILED (${failures.length}):\n- ${failures.join("\n- ")}`);
    process.exitCode = 1;
  } else {
    console.log("seance gate passed");
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
