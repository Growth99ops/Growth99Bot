// The text a person reads in Growth99's own UI, pulled from source: JSX text, the attributes people read (labels,
// titles, placeholders), sentence-like string literals and CSS `content`. Used by the vocabulary and spacing checks.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export interface UiString {
  file: string;
  line: number;
  text: string;
}

const ROOT = process.cwd();
const SOURCE = join(ROOT, "growth99/src");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const stripComments = (source: string, css: boolean): string =>
  (css ? source : source.replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (_m, lead: string) => lead))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "));

const lineAt = (source: string, index: number): number => source.slice(0, index).split("\n").length;

/** A literal that reads like words for a person: starts with a capital letter or digit, has a space or ends a
 * sentence, and holds nothing that looks like code, a selector, a path or a class list. */
export function readsLikeText(text: string): boolean {
  if (!/^[A-Z0-9“"'‘(]/.test(text)) return false;
  if (/[{}<>[\]=;|\\]|=>|^\w+\/|^[A-Z_]+$|^[A-Z][a-zA-Z]+$/.test(text)) return false;
  if (/^[a-z-]+(:[a-z-]+)*$/.test(text)) return false;
  return /\s/.test(text) || /[.!?…]$/.test(text);
}

const JSX_ATTRIBUTE = /\b(?:aria-label|title|placeholder|label|alt|subtitle|description|hint|aria-description)=(?:"([^"]*)"|\{`([^`]*)`\}|\{"([^"]*)"\})/g;
const JSX_TEXT = />([^<>{}]*[A-Za-z][^<>{}]*)</g;
const LITERAL = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\\n]|\\.)*)`/g;
const CSS_CONTENT = /content:\s*"([^"]*)"/g;

export function uiStrings(): UiString[] {
  const found: UiString[] = [];
  for (const path of files(SOURCE)) {
    const file = relative(ROOT, path);
    const css = path.endsWith(".css");
    const source = stripComments(readFileSync(path, "utf8"), css);
    const add = (text: string | undefined, index: number) => {
      const value = text?.replace(/\$\{[^}]*\}/g, "…").replace(/\s+/g, " ").trim();
      if (value && /[A-Za-z]/.test(value)) found.push({ file, line: lineAt(source, index), text: value });
    };
    if (css) {
      for (const match of source.matchAll(CSS_CONTENT)) add(match[1], match.index);
      continue;
    }
    const code = source.split("\n").filter((line) => !/^\s*(import|export \* from)\b/.test(line)).join("\n");
    const seen = new Set<number>();
    if (path.endsWith(".tsx")) {
      for (const match of code.matchAll(JSX_TEXT)) {
        if (/[;=()]|&&|\?\.|^\s*[a-z][\w.]*\s*$/.test(match[1]!)) continue;
        add(match[1], match.index);
      }
      for (const match of code.matchAll(JSX_ATTRIBUTE)) {
        seen.add(match.index + match[0].indexOf(match[1] ?? match[2] ?? match[3] ?? ""));
        add(match[1] ?? match[2] ?? match[3], match.index);
      }
    }
    for (const match of code.matchAll(LITERAL)) {
      const text = match[1] ?? match[2] ?? match[3] ?? "";
      if (seen.has(match.index + 1) || !readsLikeText(text.replace(/\$\{[^}]*\}/g, "X"))) continue;
      add(text, match.index);
    }
  }
  return found;
}
