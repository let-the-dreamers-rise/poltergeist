// Video footage kit: three 1920x1080 60 fps webm clips of the current pages, plus four colour terminal captures.
// Usage: npm run record                     (everything; build the pages first with `npm run pages`)
//        npm run record -- site-hero report (only the named parts: site-hero, site-scroll, report, terminal)
import { existsSync } from "node:fs";
import path from "node:path";
import { CLIPS, recordClips } from "./record/clips.js";
import { recordTerminal } from "./record/terminal.js";

const OUT = path.join("docs", "video");
const PARTS = [...CLIPS.map((c) => c.name), "terminal"];

async function main(): Promise<void> {
  const asked = process.argv.slice(2);
  const unknown = asked.filter((a) => !PARTS.includes(a));
  if (unknown.length) throw new Error(`Unknown part ${unknown.join(", ")}. Parts: ${PARTS.join(", ")}`);
  const want = (name: string) => asked.length === 0 || asked.includes(name);
  const clips = CLIPS.filter((c) => want(c.name));
  const missing = [...new Set(clips.map((c) => c.page))].filter((p) => !existsSync(p));
  if (missing.length) throw new Error(`${missing.join(" and ")} not found. Build the pages first: npm run pages`);

  const started = Date.now();
  // The browser clips and the CLI captures share nothing, so they run side by side.
  const written = (await Promise.all([
    clips.length ? recordClips(clips, OUT) : [],
    want("terminal") ? recordTerminal(OUT) : [],
  ])).flat();
  console.log(`\n${written.length} files in ${OUT} after ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
