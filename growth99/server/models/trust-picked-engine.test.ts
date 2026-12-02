import { describe, expect, it } from "vitest";
import { threadModelFallback, type ThreadEngine } from "../../../server/thread-model.ts";
import { trustPickedEngine } from "./trust-picked-engine.ts";

const engine = (instanceId: string, driverKind: string, unverified = false): ThreadEngine => ({
  instanceId, driverKind, enabled: true, models: { default: "m", options: [{ id: "m", label: "m" }] },
  snapshot: { state: "available", authenticated: true, ...(unverified ? { unverified: true } : {}) },
} as unknown as ThreadEngine);

describe("trustPickedEngine", () => {
  const engines = new Map([["antigravity", engine("antigravity", "antigravityAgent", true)], ["claude", engine("claude", "claudeAgent")]]);
  const lookup = (id: string) => engines.get(id);
  const own = { instanceId: "antigravity", model: "m" };
  const bot = { instanceId: "claude", model: "m" };

  it("keeps a thread on its picked engine while that engine's check is unfinished", () => {
    expect(threadModelFallback(own, bot, lookup)).toBe("unavailable");
    expect(threadModelFallback(own, bot, trustPickedEngine(lookup, own))).toBeNull();
  });

  it("trusts only the picked engine", () => {
    const trusted = trustPickedEngine(lookup, bot);
    expect(trusted("antigravity")?.snapshot.unverified).toBe(true);
  });
});
