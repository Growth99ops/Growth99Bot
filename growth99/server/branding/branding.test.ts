import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { brandingFile, parseTitle, readBranding, writeBranding } from "./branding.ts";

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
    expect(readBranding(dir)).toEqual({ title: null });
    writeBranding(dir, { title: "Growth99 Bots" });
    expect(readBranding(dir)).toEqual({ title: "Growth99 Bots" });
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(brandingFile(dir), "{ broken");
    expect(readBranding(dir)).toEqual({ title: null });
  });
});
