export interface FileDiff {
  /** Path relative to the project root, forward slashes. */
  path: string;
  status: "added" | "modified" | "deleted";
  added: string[];
  removed: string[];
}

/** Some Windows editors and agents write a UTF-8 byte order mark; it is not part of the code, so it is dropped from compared lines. */
const withoutBom = (line: string): string => line.replace(/^\uFEFF/, "");

/** Parses `git diff` output into per-file added and removed lines. */
export function parseDiff(text: string): FileDiff[] {
  const files: FileDiff[] = [];
  let current: FileDiff | undefined;
  let inHunk = false;
  for (const line of text.split(/\r?\n/)) {
    const header = /^diff --git a\/.+ b\/(.+)$/.exec(line);
    if (header) {
      current = { path: header[1]!, status: "modified", added: [], removed: [] };
      files.push(current);
      inHunk = false;
    } else if (!current) {
      continue;
    } else if (!inHunk && line.startsWith("new file mode")) {
      current.status = "added";
    } else if (!inHunk && line.startsWith("deleted file mode")) {
      current.status = "deleted";
    } else if (line.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && line.startsWith("+")) {
      current.added.push(withoutBom(line.slice(1)));
    } else if (inHunk && line.startsWith("-")) {
      current.removed.push(withoutBom(line.slice(1)));
    }
  }
  return files;
}

/** A unified diff for a file git does not track yet, in the same shape `git diff` prints. */
export function newFileDiff(file: string, content: string): string {
  const lines = content.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return [
    `diff --git a/${file} b/${file}`,
    "new file mode 100644",
    "--- /dev/null",
    `+++ b/${file}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => `+${l}`),
    "",
  ].join("\n");
}
