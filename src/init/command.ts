import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const INIT_USAGE = `Usage: poltergeist init   (copies the exorcist agent and the weakening fence into ./.kiro)`;
export const POWER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "power", "dev.kiro");

/** Files the power ships that Kiro only reads from a workspace's .kiro folder: [from, to]. */
export const WORKSPACE_FILES: Array<[string, string]> = [
  ["agents/exorcist.json", "agents/exorcist.json"],
  ["agents/exorcist.md", "agents/exorcist.md"],
  ["hooks/weakening-fence.json", "hooks/weakening-fence.json"],
];

/** `kiro-cli chat --agent exorcist` finds agents in the workspace, not in an installed power. Existing files are kept. */
export async function initCommand(_argv: string[], cwd = process.cwd()): Promise<number> {
  for (const [from, to] of WORKSPACE_FILES) {
    const target = path.join(cwd, ".kiro", to);
    if (existsSync(target)) {
      console.log(`kept     .kiro/${to} (already there)`);
      continue;
    }
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(path.join(POWER_DIR, from), target);
    console.log(`wrote    .kiro/${to}`);
  }
  console.log("Ready: npx poltergeist scan --root . --runs 30");
  return 0;
}
