import { esc } from "./html.js";

const KEYWORDS = new Set([
  "import", "export", "from", "const", "let", "var", "function", "return", "if", "else", "for", "while", "new", "await", "async",
  "class", "extends", "type", "interface", "throw", "try", "catch", "finally", "of", "in", "as", "default", "true", "false", "null", "undefined",
]);

/** One alternation per token class. Order matters: comments and strings win over operators. */
const TOKEN = /(\/\/.*$|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`?)|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)(\s*\()?/g;

/**
 * Highlights one line of TypeScript as HTML. It is a line-at-a-time scanner, which is enough for
 * diff excerpts: a template string or block comment that spans lines is coloured on its first line only.
 */
export function highlightLine(line: string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    out += esc(line.slice(last, m.index));
    last = m.index + m[0].length;
    const [text, comment, str, num, word, call] = m;
    if (comment) out += `<span class="tk-c">${esc(comment)}</span>`;
    else if (str) out += `<span class="tk-s">${esc(str)}</span>`;
    else if (num) out += `<span class="tk-n">${esc(num)}</span>`;
    else if (word && KEYWORDS.has(word)) out += `<span class="tk-k">${esc(word)}</span>${esc(call ?? "")}`;
    else if (word && call) out += `<span class="tk-f">${esc(word)}</span>${esc(call)}`;
    else out += esc(text);
  }
  return out + esc(line.slice(last));
}
