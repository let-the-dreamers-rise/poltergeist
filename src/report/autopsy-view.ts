export interface AutopsyStep {
  title: string;
  /** `file:line` when the step points at code. */
  location?: string;
  /** The source line at that location. */
  code?: string;
  /** Bullet lines under the step: the perturbations, or the assertion's expected and actual values. */
  notes: string[];
}

/**
 * Reads the Timeline section of autopsy.md (written by `poltergeist possess`) back into steps.
 * Each step looks like: `1. **Title.** `file:line` `code`` followed by `   - note` lines.
 */
export function parseAutopsy(markdown: string): AutopsyStep[] {
  const section = /^## Timeline\s*\n([\s\S]*?)(?=\n## |(?![\s\S]))/m.exec(markdown.replace(/\r\n/g, "\n"))?.[1] ?? "";
  const steps: AutopsyStep[] = [];
  for (const line of section.split(/\r?\n/)) {
    const head = /^\d+\.\s+\*\*(.+?)\.?\*\*\s*(.*)$/.exec(line);
    if (head) {
      const loc = /^`([^`]+:\d+)`(?:\s+`(.*)`)?\s*$/.exec(head[2]!.trim());
      steps.push({ title: head[1]!, location: loc?.[1], code: loc?.[2], notes: [] });
      continue;
    }
    const note = /^\s+-\s+(.*\S)\s*$/.exec(line);
    if (note && steps.length) steps[steps.length - 1]!.notes.push(note[1]!);
  }
  return steps;
}
