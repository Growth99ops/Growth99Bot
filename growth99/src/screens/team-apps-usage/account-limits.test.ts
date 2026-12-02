import { describe, expect, it } from "vitest";
import type { InstanceInfo } from "@/state/store";
import { connected, groupByProvider } from "./AccountLimits";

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
});
