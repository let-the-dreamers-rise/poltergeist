import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const [file, w, h, ...ts] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const errs: string[] = [];
p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto(pathToFileURL(path.resolve(file)).href);
await p.waitForTimeout(1500);
for (const t of ts) {
  await p.evaluate((at) => (window as any).__ghost.seek(+at), t);
  await p.waitForTimeout(150);
  await p.screenshot({ path: `tmp-${path.basename(path.dirname(file))}-${w}-${t}.png` });
}
console.log("errors", errs, "overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
await b.close(); process.exit(0);
