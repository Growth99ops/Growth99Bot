import { describe, expect, it } from "vitest";

import type { InstanceInfo } from "@/state/store";
import type { PlanProvider } from "../screens/team-apps-usage/limits-left";
import { filterByKind, needsYou, popoverPlace } from "./NotificationsPopover";
import { pageWithoutBotList } from "./full-page";
import { sparkPaths } from "./NavSpendCard";
import { providerLimits, providerStatus, windowName, windowPhrase } from "./provider-limits";
import { spendOf } from "./shell-data";

const instance = (instanceId: string, driverKind: string): InstanceInfo =>
  ({ instanceId, driverKind, displayName: "", snapshot: { state: "available", authenticated: true } } as unknown as InstanceInfo);
const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
const window = (remainingPercent: number) => ({ available: true, remainingPercent, usedPercent: null, resetsAt: null });
const row = (id: string, over: Partial<PlanProvider>): PlanProvider => ({ id, name: id, driver: "claude", plan: null, ok: true, error: null, fiveHour: closed, weekly: closed, extra: [], ...over });

describe("the nav's AI limits", () => {
  it("shows each provider's tightest window, the provider with the least left first", () => {
    const limits = providerLimits(
      [instance("c", "claudeAgent"), instance("a1", "antigravityAgent"), instance("a2", "antigravityAgent")],
      { fetchedAt: "", providers: [row("c", { fiveHour: window(62), weekly: window(71) })] },
      { fetchedAt: "", providers: [row("a1", { driver: "antigravity", weekly: window(3) }), row("a2", { driver: "antigravity", weekly: window(80) })] },
    );
    expect(limits.map((limit) => [limit.short, limit.low?.left, limit.accounts, limit.atLimit])).toEqual([["Gemini", 3, 2, 1], ["Claude", 62, 1, 0]]);
    expect(limits[1]!.more.map((meter) => meter.left)).toEqual([71]);
    expect(providerStatus(limits[0]!)).toEqual({ text: "1 at limit", tone: "warning" });
    expect(providerStatus(limits[1]!)).toEqual({ text: "Healthy", tone: "ok" });
  });

  it("never invents numbers for a provider that shares none", () => {
    const grok = { ...instance("g", "grokBuild") };
    const [limit] = providerLimits([grok], null, null);
    expect(limit!.low).toBeUndefined();
    expect(limit!.elsewhere?.url).toContain("cursor.com");
  });

  it("words the windows as people read them", () => {
    expect(windowPhrase({ section: null, label: "5-hour", left: 62, resetsAt: null })).toBe("of this session left");
    expect(windowName({ section: null, label: "Weekly", left: 71, resetsAt: null })).toBe("This week");
    expect(windowPhrase({ section: "Gemini", label: "Weekly", left: 9, resetsAt: null })).toBe("Gemini · Weekly left");
  });
});

describe("the nav's spend card", () => {
  it("adds up the 30 days and takes today from the last day", () => {
    const spend = spendOf({ totals: { costUsd: 12.5 } as never, buckets: [{ costUsd: 2 }, { costUsd: 10.5 }] as never });
    expect(spend).toEqual({ total: 12.5, today: 10.5, daily: [2, 10.5] });
  });

  it("draws the line across the whole card, highest day at the top", () => {
    const paths = sparkPaths([0, 5, 10]);
    expect(paths?.line).toBe("M0 31 L90 17 L180 3");
    expect(paths?.area.endsWith("L180 34 L0 34 Z")).toBe(true);
    expect(sparkPaths([4])).toBeNull();
  });
});

describe("the notifications popover", () => {
  const entries = [{ kind: "question" as const }, { kind: "done" as const }, { kind: "routine-failed" as const }, { kind: "brief" as const }];
  it("puts what waits on the person under Needs you and the rest under Updates", () => {
    expect(filterByKind(entries, "needs-you").map((entry) => entry.kind)).toEqual(["question", "routine-failed"]);
    expect(filterByKind(entries, "updates").map((entry) => entry.kind)).toEqual(["done", "brief"]);
    expect(filterByKind(entries, "all")).toHaveLength(4);
    expect(needsYou("secret")).toBe(true);
    expect(needsYou("spend")).toBe(false);
  });
});

describe("the notifications popover's place", () => {
  it("hangs under the bell with its right edge on the bell's, as V6 Notifications", () => {
    expect(popoverPlace({ bottom: 53, right: 1290 }, 1440)).toEqual({ top: 62, right: 150 });
  });

  it("keeps clear of the window's edge", () => {
    expect(popoverPlace({ bottom: 53, right: 1440 }, 1440)).toEqual({ top: 62, right: 16 });
  });
});

describe("pages without the bot list", () => {
  it("are Team and Apps; the chat and every other view keep it", () => {
    expect(pageWithoutBotList("team-map")).toBe(true);
    expect(pageWithoutBotList("published-apps")).toBe(true);
    expect(pageWithoutBotList("chat")).toBe(false);
    expect(pageWithoutBotList("files")).toBe(false);
  });
});
