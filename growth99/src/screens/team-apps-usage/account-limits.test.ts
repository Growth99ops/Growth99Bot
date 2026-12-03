import { describe, expect, it } from "vitest";
import type { InstanceInfo } from "@/state/store";
import { connected, groupByProvider, usageLine } from "./AccountLimits";

const instance = (instanceId: string, driverKind: string, snapshot: Partial<InstanceInfo["snapshot"]>): InstanceInfo =>
  ({ instanceId, driverKind, displayName: "", snapshot: { state: "available", ...snapshot } } as unknown as InstanceInfo);

describe("Usage accounts", () => {
  it("counts only signed-in accounts, or ones that report limits, as connected", () => {
    expect(connected(instance("a", "antigravityAgent", { authenticated: true }), undefined)).toBe(true);
    expect(connected(instance("g", "grokAgent", { authenticated: false }), undefined)).toBe(false);
    expect(connected(instance("c", "cursor", { state: "unavailable" }), undefined)).toBe(false);
    expect(connected(instance("x", "claudeAgent", {}), { ok: true } as never)).toBe(true);
  });

  it("groups accounts by provider", () => {
    const groups = groupByProvider([instance("a", "antigravityAgent", {}), instance("a2", "antigravityAgent", {}), instance("c", "claudeAgent", {})]);
    expect(groups.map((group) => [group.label, group.accounts.length])).toEqual([["Antigravity (Google)", 2], ["Claude", 1]]);
  });

  it("keeps each pay-per-use key apart, under the name it has in Settings", () => {
    const key = (id: string, name: string): InstanceInfo => ({ ...instance(id, "openaiCompat", {}), displayName: name, access: "api" } as InstanceInfo);
    const groups = groupByProvider([key("k1", "OpenAI"), key("k2", "Google Gemini"), instance("a", "antigravityAgent", {}), instance("a2", "antigravityAgent", {})]);
    expect(groups.map((group) => [group.label, group.accounts.length])).toEqual([["OpenAI", 1], ["Google Gemini", 1], ["Antigravity (Google)", 2]]);
  });

  it("says what an account used this period", () => {
    expect(usageLine(undefined)).toBe("Not used in this period");
    expect(usageLine({ turns: 3, tokens: 1200, costUsd: 0, unpriced: 3 })).toContain("tokens · 3 turns this period");
    expect(usageLine({ turns: 1, tokens: 10, costUsd: 2.5, unpriced: 0 })).toContain("1 turn this period");
  });
});
