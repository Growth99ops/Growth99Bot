import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const THEME = join(import.meta.dirname, ".");

/** Braces outside comments and strings, as the build's CSS parser counts them. */
function braceDepths(css: string): { end: number; lowest: number } {
  let depth = 0;
  let lowest = 0;
  for (let i = 0; i < css.length; i++) {
    if (css.startsWith("/*", i)) {
      i = css.indexOf("*/", i + 2) + 1;
      continue;
    }
    const ch = css[i];
    if (ch === "\"" || ch === "'") {
      for (i++; i < css.length && css[i] !== ch; i++) if (css[i] === "\\") i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") lowest = Math.min(lowest, --depth);
  }
  return { end: depth, lowest };
}

describe("Growth99 stylesheets", () => {
  const files = ["growth99-theme.css", ...readdirSync(join(THEME, "screens")).filter((name) => name.endsWith(".css")).map((name) => join("screens", name))];
  it.each(files)("%s closes every block it opens", (file) => {
    expect(braceDepths(readFileSync(join(THEME, file), "utf8"))).toEqual({ end: 0, lowest: 0 });
  });
});
