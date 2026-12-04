import { esc } from "./html.js";

/** Colours one line of recorded terminal output. The text is escaped first, so only our own spans appear. */
function termLine(line: string, i: number): string {
  const text = esc(line)
    .replace(/☠/g, `<span class="no">☠</span>`)
    .replace(/\b(HAUNTED|POSSESSED)\b/g, `<span class="no">$1</span>`)
    .replace(/\bSTABLE\b/g, `<span class="ok">STABLE</span>`);
  const cls = line.startsWith("$ ") ? "p" : line.startsWith("✗") || line.startsWith("☠") ? "no" : line.startsWith("✓") ? "ok" : line.startsWith("wrote ") ? "mu" : "";
  return `<span class="tl-line${cls ? ` ${cls}` : ""}" style="--i:${i};--ch:${Math.max(8, line.length)}">${text || " "}</span>`;
}

export interface TryOptions {
  title: string;
  /** The command shown in the copy box, without the `$ ` prompt. */
  command: string;
  /** Recorded output, one entry per line, the command line included. */
  recorded: string[];
  lead: string;
}

export function renderTry(o: TryOptions): string {
  return `<section class="chapter" id="try" aria-labelledby="h-try"><div class="wrap">
  <div class="chapter-head rv">
    <p class="eyebrow"><span class="num">→</span><span>Try it</span></p>
    <h2 class="h2" id="h-try">${o.title}</h2>
    <p class="sub">${o.lead}</p>
  </div>
  <div class="cmd rv"><code><span class="p">$</span> ${esc(o.command)}</code>
    <button class="btn btn-ghost copy" type="button" data-copy="${esc(o.command)}" aria-label="Copy the command"><span class="cp">Copy</span><span class="ck">✓ Copied</span></button></div>
  <div class="panel term"><div class="term-h"><span>recorded output</span><span>${o.recorded.length} lines</span></div>
  <pre aria-label="Recorded terminal output">${o.recorded.map(termLine).join("")}</pre></div>
</div></section>`;
}

const ICONS: Array<{ name: string; text: string; svg: string }> = [
  { name: "Specs", text: "Requirements written in EARS form. Each task in tasks.md traces back to one.", svg: `<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>` },
  { name: "Steering", text: "Product, tech, the exorcism canon and this design system, loaded into every agent call.", svg: `<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>` },
  { name: "Hooks", text: "Verify on save, canon sync, a fence that denies test-weakening writes, and report regeneration.", svg: `<path d="M12 3v8"/><path d="M12 11a4 4 0 1 0 4 4"/><path d="M16 15h4"/>` },
  { name: "Headless exorcist", text: "kiro-cli chat --no-interactive in a git worktree, up to four revisions per ghost.", svg: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m7 10 3 2-3 2M13 14h4"/>` },
  { name: "Power", text: "The agent, steering, canon and fence in one install: kiro-cli powers install ./power.", svg: `<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>` },
];

export function renderKiro(): string {
  const items = ICONS.map((x, i) => `<div class="rv" style="--i:${i}"><svg viewBox="0 0 24 24" aria-hidden="true">${x.svg}</svg><h3>${esc(x.name)}</h3><p>${esc(x.text)}</p></div>`).join("");
  return `<section class="chapter" id="kiro" aria-labelledby="h-kiro"><div class="wrap">
  <div class="chapter-head rv">
    <p class="eyebrow"><span class="num">⌘</span><span>Built with Kiro</span></p>
    <h2 class="h2" id="h-kiro">Five Kiro features, one <em class="serif">exorcist</em>.</h2>
  </div>
  <div class="five">${items}</div>
</div></section>`;
}

export interface FooterLink {
  label: string;
  /** Empty until the destination exists: the label is then shown as plain text with a "soon" note. */
  href: string;
}

export function renderFooter(links: FooterLink[]): string {
  const items = links.map((l) => (l.href ? `<a href="${esc(l.href)}">${esc(l.label)}</a>` : `<span>${esc(l.label)} (soon)</span>`)).join("");
  return `<footer class="foot"><div class="wrap">
  <p class="word" aria-hidden="true">POLTERGEIST</p>
  <div class="foot-row"><nav aria-label="Project links">${items}</nav><small>No tests were harmed. MIT licensed.</small></div>
</div></footer>`;
}
