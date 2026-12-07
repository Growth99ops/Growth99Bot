import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { ModelSelection } from "../../../shared/wire.ts";
import { createLimitTakeover, type TakeoverEngine } from "../../../server/host/limit-takeover.ts";
import { poolBackups, readPool, startAccountPool, withAccountPool, type PoolEngine, type Selection } from "./pool.ts";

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
    const own = [{ instanceId: "antigravity-2", model: "gemini-pro" }];
    expect(withAccountPool(own, { instanceId: "antigravity", model: "gemini-pro" }, engines)).toEqual(own);
    expect(readPool(dir)).toEqual({ enabled: false, otherProviders: false });
  });

  it("pools one provider on its own switch, whatever the others say", () => {
    const settings = { enabled: false, otherProviders: false, providers: { antigravityAgent: true } };
    expect(poolBackups({ instanceId: "antigravity", model: "gemini-pro" }, engines, settings).map((pick) => pick.instanceId)).toEqual(["antigravity-2", "antigravity-3"]);
    expect(poolBackups({ instanceId: "claude", model: "sonnet" }, [...engines, engine("claude-2", "claudeAgent", ["sonnet"])], settings)).toEqual([]);
    expect(poolBackups({ instanceId: "antigravity", model: "gemini-pro" }, engines, { enabled: true, otherProviders: false, providers: { antigravityAgent: false } })).toEqual([]);
  });

  it("goes round the provider's accounts from the one the thread is on, keeping its model's thinking level", () => {
    const settings = { enabled: false, otherProviders: false, providers: { antigravityAgent: true } };
    expect(poolBackups({ instanceId: "antigravity-2", model: "gemini-pro", variant: "high" }, engines, settings)).toEqual([
      { instanceId: "antigravity-3", model: "gemini-flash" },
      { instanceId: "antigravity", model: "gemini-pro", variant: "high" },
    ]);
  });

  it("follows the thread's model, not the bot's default", () => {
    dir = mkdtempSync(join(tmpdir(), "g99-pool-"));
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(join(dir, "growth99", "account-pool.json"), JSON.stringify({ enabled: false, otherProviders: false, providers: { antigravityAgent: true } }));
    startAccountPool(dir);
    expect(withAccountPool([] as Selection[], { instanceId: "antigravity-3", model: "gemini-flash" }, engines).map((pick) => pick.instanceId)).toEqual(["antigravity", "antigravity-2"]);
    expect(withAccountPool([], undefined, engines)).toEqual([]);
  });

  it("keeps a bot pinned to one account off the pool", () => {
    dir = mkdtempSync(join(tmpdir(), "g99-pool-"));
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(join(dir, "growth99", "account-pool.json"), JSON.stringify({ enabled: false, otherProviders: false, providers: { antigravityAgent: true }, pinned: { "bot-1": true } }));
    startAccountPool(dir);
    const from = { instanceId: "antigravity", model: "gemini-pro" };
    expect(withAccountPool([] as Selection[], from, engines, "bot-1")).toEqual([]);
    expect(withAccountPool([] as Selection[], from, engines, "bot-2").length).toBe(2);
  });

  it("stands in for a signed-out Antigravity account and never rotates sign-ins at a usage limit", () => {
    dir = mkdtempSync(join(tmpdir(), "g99-pool-"));
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(join(dir, "growth99", "account-pool.json"), JSON.stringify({ enabled: false, otherProviders: false, providers: { antigravityAgent: true } }));
    startAccountPool(dir);
    const takeoverEngines = engines.filter((one) => one.enabled).map((one): TakeoverEngine => ({
      instanceId: one.instanceId, driverKind: one.driverKind, snapshot: { state: "available", authenticated: true },
      models: { default: one.models.default, options: one.models.options.map(({ id }) => ({ id, label: id })) },
      capabilities: { agentsMcp: true, customMcp: true, composioMcp: true } as unknown as TakeoverEngine["capabilities"],
    }));
    const from = { instanceId: "antigravity", model: "gemini-pro" };
    const takeover = createLimitTakeover({
      file: join(dir, "notices.json"), holdsFile: join(dir, "holds.json"), engines: () => takeoverEngines, configs: () => ({}), context: {},
      blockedUntil: () => null, engineName: (id) => id, tell: () => {}, record: () => {},
      chosen: (botId, thread) => withAccountPool([] as ModelSelection[], thread ?? from, engines, botId),
      signedOutChosen: (botId, thread) => withAccountPool([] as ModelSelection[], thread ?? from, engines, botId),
    });
    expect(takeover.backups("bot-1", from, "engine"), "another sign-in to the same plan never carries a limit").toEqual([]);
    expect(takeover.backups("bot-1", from, "signed-out").map((pick) => pick.instanceId)).toEqual(["antigravity-2", "antigravity-3"]);
  });
});
