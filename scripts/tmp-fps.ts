import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const b = await chromium.launch();
for (const file of process.argv.slice(2)) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(pathToFileURL(path.resolve(file)).href);
  await p.waitForTimeout(1500);
  const a = await p.evaluate(() => (window as any).__ghost.frames);
  await p.waitForTimeout(3000);
  const z = await p.evaluate(() => (window as any).__ghost.frames);
  console.log(file, w, ((z - a) / 3).toFixed(1));
  await p.close();
}
await b.close(); process.exit(0);
