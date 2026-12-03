// A letter-to-letter join: two pieces of text that read as one word ("PeopleMembers") because nothing separates them
// in the page's text, which is what screen readers and copy-paste get, even when the layout shows them apart.

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const SKIPPED = new Set(["SCRIPT", "STYLE", "svg", "SVG", "TEMPLATE"]);
/** Elements whose accessible name is their text, read as one string. */
const NAMED_BY_TEXT = "button, a, h1, h2, h3, h4, h5, h6, label, summary, legend, th, td, [role=button], [role=link], [role=menuitem], [role=option], [role=tab], [role=heading], [role=cell]";
/** Inline elements: run together with their neighbours wherever they are. */
const INLINE = new Set(["SPAN", "B", "STRONG", "EM", "I", "CODE", "KBD", "TIME", "SMALL", "MARK", "ABBR", "SUB", "SUP", "S", "U"]);

const inline = (node: Node): boolean => node.nodeType === Node.TEXT_NODE || INLINE.has((node as Element).tagName);

function shown(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) return true;
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const element = node as Element;
  return !SKIPPED.has(element.tagName) && element.getAttribute("aria-hidden") !== "true" && !element.hasAttribute("hidden");
}

function text(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!shown(node)) return "";
  return [...node.childNodes].map(text).join("");
}

/** Each place in `root` where one piece of text ends in a letter or digit and the next starts with one, and the two
 * are read as one string: inside a control or heading named by its text, or as neighbouring inline elements. */
export function letterJoins(root: Element): string[] {
  const joins: string[] = [];
  const walk = (element: Element) => {
    const parts = [...element.childNodes].filter(shown).map((node) => ({ node, text: text(node) })).filter((part) => part.text !== "");
    const named = element.closest(NAMED_BY_TEXT) !== null;
    for (let at = 1; at < parts.length; at += 1) {
      const before = parts[at - 1]!, after = parts[at]!;
      if (before.node.nodeType === Node.TEXT_NODE && after.node.nodeType === Node.TEXT_NODE) continue;
      if (!named && !(inline(before.node) && inline(after.node))) continue;
      if (LETTER_OR_DIGIT.test(before.text.at(-1) ?? "") && LETTER_OR_DIGIT.test(after.text[0] ?? "")) joins.push(`${before.text.trim()}|${after.text.trim()}`);
    }
    for (const child of element.children) if (shown(child)) walk(child);
  };
  walk(root);
  return joins;
}

/** Text drawn by CSS (`content: "…"`) is read straight after the element's own text, so it needs an alternative that
 * starts with a space, or an empty one when it repeats what the element already says. Returns the rules that have
 * neither. */
export function unseparatedCssContent(css: string): string[] {
  const missing: string[] = [];
  for (const match of css.matchAll(/content:\s*([^;]+);/g)) {
    const value = match[1]!.trim();
    const drawsText = /^attr\(|^"[^"]*[\p{L}\p{N}][^"]*"/u.test(value);
    if (!drawsText || /^"\s/.test(value) || /\/\s*"/.test(value)) continue;
    missing.push(value);
  }
  return missing;
}
