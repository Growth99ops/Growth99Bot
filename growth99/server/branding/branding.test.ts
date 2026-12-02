import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { brandingFile, MAX_FAVICON, parseFavicon, parseTitle, readBranding, writeBranding } from "./branding.ts";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "g99-branding-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("title", () => {
  it("tidies spaces and treats empty as the default", () => {
    expect(parseTitle("  Growth99   Bots ")).toEqual({ ok: true, title: "Growth99 Bots" });
    expect(parseTitle("   ")).toEqual({ ok: true, title: null });
    expect(parseTitle(null)).toEqual({ ok: true, title: null });
  });

  it("refuses what a tab cannot show", () => {
    expect(parseTitle("x".repeat(61)).ok).toBe(false);
    expect(parseTitle("bad\u0007title").ok).toBe(false);
    expect(parseTitle(42).ok).toBe(false);
  });

  it("saves and reads back, and a missing or damaged file is the default", () => {
    expect(readBranding(dir)).toEqual({ title: null, favicon: null });
    writeBranding(dir, { title: "Growth99 Bots", favicon: null });
    expect(readBranding(dir)).toEqual({ title: "Growth99 Bots", favicon: null });
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(brandingFile(dir), "{ broken");
    expect(readBranding(dir)).toEqual({ title: null, favicon: null });
  });

  it("reads a file saved before the icon existed", () => {
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(brandingFile(dir), JSON.stringify({ title: "Old" }));
    expect(readBranding(dir)).toEqual({ title: "Old", favicon: null });
  });
});

describe("favicon", () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it("takes a small picture as a data: URI and empty as the default", () => {
    expect(parseFavicon(png)).toEqual({ ok: true, favicon: png });
    expect(parseFavicon(null)).toEqual({ ok: true, favicon: null });
    expect(parseFavicon("")).toEqual({ ok: true, favicon: null });
  });

  it("refuses links, other types, broken data and oversized pictures", () => {
    expect(parseFavicon("https://example.com/icon.png").ok).toBe(false);
    expect(parseFavicon("data:text/html;base64,PGgxPg==").ok).toBe(false);
    expect(parseFavicon("data:image/png;base64,<script>").ok).toBe(false);
    expect(parseFavicon(`data:image/png;base64,${"A".repeat(MAX_FAVICON)}`).ok).toBe(false);
    expect(parseFavicon(42).ok).toBe(false);
  });

  it("saves beside the title", () => {
    writeBranding(dir, { title: null, favicon: png });
    expect(readBranding(dir)).toEqual({ title: null, favicon: png });
  });
});
