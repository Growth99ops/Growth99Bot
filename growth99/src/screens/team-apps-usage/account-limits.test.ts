import { describe, expect, it } from "vitest";
import type { InstanceInfo } from "@/state/store";
import { connected, groupByProvider, usageLine } from "./AccountLimits";
import { byMostConstrained, CLAUDE_TOKEN_LIMITS, limitsLabel, mergeRows, metersOf, meterText, toneOf, usageElsewhere, whyNoLimits, type Meter, type PlanProvider } from "./limits-left";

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

describe("Usage limits left", () => {
  const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
  const row = (over: Partial<PlanProvider>): PlanProvider => ({ id: "c", name: "Claude", driver: "claude", plan: null, ok: true, error: null, fiveHour: closed, weekly: closed, extra: [], ...over });
  const now = new Date(2026, 11, 5, 9, 0).getTime();
  const at = (days: number, hour: number, minute = 0) => new Date(2026, 11, 5 + days, hour, minute).toISOString();
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  it("shows what is left of each window, not what was used", () => {
    const meters = metersOf(row({
      fiveHour: { available: true, remainingPercent: 98, usedPercent: 2, resetsAt: at(0, 14, 30) },
      weekly: { available: true, remainingPercent: null, usedPercent: 94, resetsAt: at(5, 10) },
    }));
    expect(meters.map((meter) => [meter.label, meter.left])).toEqual([["5-hour", 98], ["Weekly", 6]]);
    expect(meterText(meters[0]!, now)).toBe(`5-hour · 98% left · resets ${clock(at(0, 14, 30))}`);
    expect(meterText(meters[1]!, now)).toMatch(/^Weekly · 6% left · resets \S+ /u);
    expect(limitsLabel("Claude", meters)).toBe("Claude usage: 5-hour 98% left, Weekly 6% left");
  });

  it("names Antigravity's model groups and leaves a full, untouched window without a reset", () => {
    const meters = metersOf(row({ driver: "antigravity", models: [{ name: "Gemini", windows: [{ label: "Weekly", remainingPercent: 0, usedPercent: 100, resetsAt: null }] }] }));
    expect(limitsLabel("Antigravity (Google) · lalit@example.com", meters)).toBe("Antigravity (Google) · lalit@example.com usage: Gemini · Weekly 0% left");
    expect(meterText(meters[0]!, now)).toBe("Gemini · Weekly · 0% left");
  });

  it("colours by what is left: plenty, getting low at 25%, out at 5%", () => {
    expect([100, 26, 25, 6, 5, 0].map(toneOf)).toEqual(["ok", "ok", "warning", "warning", "danger", "danger"]);
  });

  it("puts the most constrained account first", () => {
    const meters: Record<string, Meter[]> = { a: [{ section: null, label: "Weekly", left: 60, resetsAt: null }], b: [{ section: null, label: "Weekly", left: 6, resetsAt: null }], c: [] };
    expect(byMostConstrained(["c", "a", "b"], (id) => meters[id]!)).toEqual(["b", "a", "c"]);
  });

  it("lets a Growth99 row replace upstream's for the same account", () => {
    const rows = mergeRows({ fetchedAt: "", providers: [row({ id: "x", ok: false })] }, { fetchedAt: "", providers: [row({ id: "x", ok: true, driver: "antigravity" })] });
    expect(rows.get("x")?.driver).toBe("antigravity");
  });

  it("says plainly how to see an expired Claude sign-in's limits", () => {
    const claude = instance("c", "claudeAgent", { authenticated: true });
    const state = { reading: false, antigravityReading: false, antigravityFailed: false };
    expect(whyNoLimits(claude, row({ ok: false, error: "Sign in again in Claude" }), state)).toBe("Sign in again in Settings → AI → Claude to see its limits.");
    expect(whyNoLimits(instance("a", "antigravityAgent", { authenticated: true }), undefined, { ...state, antigravityReading: true })).toBe("Reading limits…");
    expect(whyNoLimits(instance("g", "grokAgent", { authenticated: true }), undefined, { ...state, grokReading: true })).toBe("Reading limits…");
  });

  it("tells how to see the limits of a Claude signed in with a token from the server's environment, not as a failure", () => {
    const token = instance("c", "claudeAgent", { authenticated: true, account: { method: "token" } } as Partial<InstanceInfo["snapshot"]>);
    const state = { reading: false, antigravityReading: false, antigravityFailed: false };
    expect(whyNoLimits(token, row({ ok: false, error: "Sign in again in Claude Code" }), state)).toBe(CLAUDE_TOKEN_LIMITS);
    expect(whyNoLimits(token, undefined, state)).toBe(CLAUDE_TOKEN_LIMITS);
    expect(CLAUDE_TOKEN_LIMITS).toContain("Settings → AI → Claude");
    expect(CLAUDE_TOKEN_LIMITS).not.toMatch(/couldn't|failed|error/iu);
  });

  it("links Grok Build's usage to Cursor's dashboard", () => {
    expect(usageElsewhere(instance("g", "grokBuild", { authenticated: true }))?.url).toBe("https://cursor.com/dashboard");
    expect(usageElsewhere(instance("c", "claudeAgent", {}))).toBeNull();
  });
});
