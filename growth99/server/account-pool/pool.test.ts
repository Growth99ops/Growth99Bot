import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { poolBackups, readPool, startAccountPool, withAccountPool, type PoolEngine } from "./pool.ts";

const engine = (instanceId: string, driverKind: string, models: string[], enabled = true): PoolEngine => ({
  instanceId, driverKind, enabled, models: { default: models[0]!, options: models.map((id) => ({ id })) },
});

const engines = [
  engine("antigravity", "antigravityAgent", ["gemini-pro", "gemini-flash"]),
  engine("antigravity-2", "antigravityAgent", ["gemini-pro", "gemini-flash"]),
  engine("antigravity-3", "antigravityAgent", ["gemini-flash"]),
  engine("antigravity-off", "antigravityAgent", ["gemini-pro"], false),
  engine("claude", "claudeAgent", ["sonnet"]),
];

describe("account pool", () => {
  let dir: string | null = null;
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = null; });

  it("offers nothing while off", () => {
    expect(poolBackups({ instanceId: "antigravity", model: "gemini-pro" }, engines, { enabled: false, otherProviders: true })).toEqual([]);
  });

  it("offers the same provider's other enabled accounts, on the same model when they have it", () => {
    expect(poolBackups({ instanceId: "antigravity", model: "gemini-pro" }, engines, { enabled: true, otherProviders: false })).toEqual([
      { instanceId: "antigravity-2", model: "gemini-pro" },
      { instanceId: "antigravity-3", model: "gemini-flash" },
    ]);
  });

  it("adds other providers on their default model only when asked", () => {
    const picks = poolBackups({ instanceId: "antigravity", model: "gemini-pro" }, engines, { enabled: true, otherProviders: true });
    expect(picks.at(-1)).toEqual({ instanceId: "claude", model: "sonnet" });
  });

  it("keeps the bot's own backups first and never repeats one", () => {
    dir = mkdtempSync(join(tmpdir(), "g99-pool-"));
    startAccountPool(dir);
    const bot = { modelSelection: { instanceId: "antigravity", model: "gemini-pro" } };
    const own = [{ instanceId: "antigravity-2", model: "gemini-pro" }];
    expect(withAccountPool(own, bot, engines)).toEqual(own);
    expect(readPool(dir)).toEqual({ enabled: false, otherProviders: false });
  });
});
