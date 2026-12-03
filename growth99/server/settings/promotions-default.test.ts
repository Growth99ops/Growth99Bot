import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { savedPromotions, withPromotionsDefault } from "./promotions-default.ts";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "g99-promotions-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const sent = { features: { promotions: true, threadTabs: false } };

describe("promotional messages default", () => {
  it("are off when nothing was saved", () => {
    writeFileSync(join(dir, "config.json"), JSON.stringify({ signIn: { admins: [] } }));
    expect(withPromotionsDefault(sent, savedPromotions(dir))).toEqual({ features: { promotions: false, threadTabs: false } });
  });

  it("keep a saved choice, on or off", () => {
    writeFileSync(join(dir, "config.json"), JSON.stringify({ features: { promotions: true } }));
    expect(withPromotionsDefault(sent, savedPromotions(dir))).toBe(sent);
    writeFileSync(join(dir, "config.json"), JSON.stringify({ features: { promotions: false } }));
    const off = { features: { promotions: false } };
    expect(withPromotionsDefault(off, savedPromotions(dir))).toBe(off);
  });

  it("leaves a config without features alone", () => {
    expect(withPromotionsDefault({ profile: {} }, savedPromotions(dir))).toEqual({ profile: {} });
  });
});
