export interface Side {
  no: number;
  text: string;
}

/** One line of the split view. A context line fills both sides; a change fills one or both. */
export type DiffRow =
  | { kind: "hunk"; header: string }
  | { kind: "ctx"; left: Side; right: Side }
  | { kind: "change"; left?: Side; right?: Side };

export interface DiffFile {
  path: string;
  status: "added" | "modified" | "deleted";
  added: number;
  removed: number;
  rows: DiffRow[];
}

/** First old and new line numbers of a hunk, from its `@@ -a,b +c,d @@` header. */
function hunkStart(header: string, file: string): [number, number] {
  const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(header);
  if (!m) throw new Error(`Cannot read the hunk header "${header}" in the patch for ${file}.`);
  return [Number(m[1]), Number(m[2])];
}

/** Parses a unified diff (`git diff` output) into per-file split-view rows. */
export function splitDiff(patch: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | undefined;
  let inHunk = false;
  let oldNo = 0;
  let newNo = 0;
  let dels: Side[] = [];
  let adds: Side[] = [];

  const flush = () => {
    const n = Math.max(dels.length, adds.length);
    for (let i = 0; i < n; i++) file!.rows.push({ kind: "change", left: dels[i], right: adds[i] });
    dels = [];
    adds = [];
  };

  for (const line of patch.split(/\r?\n/)) {
    const header = /^diff --git a\/.+ b\/(.+)$/.exec(line);
    if (header) {
      if (file) flush();
      file = { path: header[1]!, status: "modified", added: 0, removed: 0, rows: [] };
      files.push(file);
      inHunk = false;
    } else if (!file) {
      continue;
    } else if (!inHunk && line.startsWith("new file mode")) {
      file.status = "added";
    } else if (!inHunk && line.startsWith("deleted file mode")) {
      file.status = "deleted";
    } else if (line.startsWith("@@")) {
      flush();
      [oldNo, newNo] = hunkStart(line, file.path);
      inHunk = true;
      file.rows.push({ kind: "hunk", header: line });
    } else if (inHunk && line.startsWith("-")) {
      dels.push({ no: oldNo++, text: line.slice(1) });
      file.removed++;
    } else if (inHunk && line.startsWith("+")) {
      adds.push({ no: newNo++, text: line.slice(1) });
      file.added++;
    } else if (inHunk && line.startsWith(" ")) {
      flush();
      file.rows.push({ kind: "ctx", left: { no: oldNo++, text: line.slice(1) }, right: { no: newNo++, text: line.slice(1) } });
    }
  }
  if (file) flush();
  return files;
}
