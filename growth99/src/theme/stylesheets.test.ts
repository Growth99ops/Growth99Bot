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

  it("keep the Apps page's saved apps, their filter and Team and Apps without the bot list", () => {
    const apps = readFileSync(join(THEME, "screens", "team-apps-usage.css"), "utf8");
    for (const rule of ["main:has([data-published-apps])", "[data-local-apps] > ul", ".g99-apps-filter", '[data-g99-app-filter="site"] li[data-g99-kind="tool"]', ".g99-app-desc"]) {
      expect(apps).toContain(rule);
    }
    expect(readFileSync(join(THEME, "screens", "shell.css"), "utf8")).toContain('[data-g99-full-page] [data-look="sidebar"]');
    const all = files.map((file) => readFileSync(join(THEME, file), "utf8")).join("\n");
    expect(all).not.toMatch(/\[data-g99-app-filter\][^{]*\{\s*display:\s*none/);
  });

  it("keep the composer's tools row as wide as its content, so the model button stays under the message box", () => {
    const chat = readFileSync(join(THEME, "screens", "chat.css"), "utf8");
    const rule = /\[data-look="composer"\] \[data-composer-tools\] \{([^}]*)\}/.exec(chat)?.[1] ?? "";
    expect(rule).toMatch(/margin-left:\s*-/);
    expect(rule).toMatch(/flex:\s*1 1 auto;/);
  });

  it.each(files)("%s leaves Chromium's scrollbars to upstream's slim pill", (file) => {
    const css = readFileSync(join(THEME, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const outsideFirefox = css.replace(/@supports \(-moz-appearance: none\) \{[\s\S]*?\n\}/g, "");
    expect(outsideFirefox).not.toMatch(/scrollbar-color\s*:/);
    expect(outsideFirefox).not.toMatch(/scrollbar-width\s*:\s*thin/);
  });
});
