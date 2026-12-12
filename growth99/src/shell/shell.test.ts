import { describe, expect, it } from "vitest";

import type { InstanceInfo } from "@/state/store";
import type { PlanProvider } from "../screens/team-apps-usage/limits-left";
import { limitTipPlace, railTipPlace } from "./floating-tip";
import { NAV_COLLAPSED_KEY, navFolded, readNavCollapsed, writeNavCollapsed } from "./nav-collapse";
import { filterByKind, needsYou, popoverPlace } from "./NotificationsPopover";
import { pageWithoutBotList } from "./full-page";
import { sparkPaths } from "./NavSpendCard";
import { providerLimits, providerLimitsFromSummary, providerStatus, windowName, windowPhrase } from "./provider-limits";
import { spendOf } from "./shell-data";

const instance = (instanceId: string, driverKind: string): InstanceInfo =>
  ({ instanceId, driverKind, displayName: "", snapshot: { state: "available", authenticated: true } } as unknown as InstanceInfo);
const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
const window = (remainingPercent: number) => ({ available: true, remainingPercent, usedPercent: null, resetsAt: null });
const row = (id: string, over: Partial<PlanProvider>): PlanProvider => ({ id, name: id, driver: "claude", plan: null, ok: true, error: null, fiveHour: closed, weekly: closed, extra: [], ...over });

describe("the nav's AI limits", () => {
  it("shows each provider's tightest window across its accounts, the provider with the least left first", () => {
    const limits = providerLimits(
      [instance("c", "claudeAgent"), { ...instance("a1", "antigravityAgent"), displayName: "Work Google" }, instance("a2", "antigravityAgent")],
      { fetchedAt: "", providers: [row("c", { fiveHour: window(12), weekly: window(71) })] },
      { fetchedAt: "", providers: [row("a1", { driver: "antigravity", weekly: window(3) }), row("a2", { driver: "antigravity", weekly: window(80), email: "b@example.com" })] },
    );
    expect(limits.map((limit) => [limit.short, limit.low?.left, limit.accounts, limit.atLimit])).toEqual([["Claude", 12, 1, 0], ["Gemini", 42, 2, 1]]);
    expect(limits[0]!.more.map((meter) => meter.left)).toEqual([71]);
    expect(limits[0]!.each).toBeUndefined();
    expect(limits[1]!.each).toEqual([
      { name: "Work Google", low: expect.objectContaining({ left: 3 }), meters: [expect.objectContaining({ left: 3 })] },
      { name: "b@example.com", low: expect.objectContaining({ left: 80 }), meters: [expect.objectContaining({ left: 80 })] },
    ]);
    expect(providerStatus(limits[0]!)).toEqual({ text: "Getting low", tone: "warning" });
    expect(providerStatus(limits[1]!)).toEqual({ text: "1 of 2 at limit", tone: "warning" });
  });

  it("draws a member's lines from the server's summary, with no account names", () => {
    const limits = providerLimitsFromSummary([
      { driverKind: "antigravityAgent", accounts: 4, reporting: 4, atLimit: 1, windows: [
        { section: "Gemini", label: "5-hour", left: 90, resetsAt: null, accounts: 4, atLimit: 0 },
        { section: "Gemini", label: "Weekly", left: 75, resetsAt: null, accounts: 4, atLimit: 1 },
      ] },
    ], [instance("a1", "antigravityAgent")]);
    expect(limits).toHaveLength(1);
    expect(limits[0]).toMatchObject({ short: "Gemini", accounts: 4, atLimit: 1, low: { label: "Weekly", left: 75 } });
    expect(limits[0]!.instance?.instanceId).toBe("a1");
    expect(limits[0]!.more.map((window) => window.label)).toEqual(["5-hour"]);
    expect(limits[0]!.each).toBeUndefined();
    expect(providerStatus(limits[0]!)).toEqual({ text: "1 of 4 at limit", tone: "warning" });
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

describe("the AI limits details' place", () => {
  const viewport = { width: 1440, height: 900 };
  const tip = { width: 280, height: 240 };

  it("sits beside the nav, its bottom 14px under the row's, as V6 Sidebar limits", () => {
    expect(limitTipPlace({ top: 600, bottom: 630, right: 219, height: 30 }, 240, tip, viewport)).toEqual({ left: 254, top: 404 });
  });

  it("stays inside the window near its top and bottom", () => {
    expect(limitTipPlace({ top: 40, bottom: 70, right: 219, height: 30 }, 240, tip, viewport).top).toBe(8);
    expect(limitTipPlace({ top: 880, bottom: 910, right: 219, height: 30 }, 240, tip, { width: 1440, height: 700 }).top).toBe(452);
  });

  it("follows the folded nav and never runs off a narrow window", () => {
    expect(limitTipPlace({ top: 600, bottom: 630, right: 66, height: 30 }, 72, tip, viewport).left).toBe(86);
    expect(limitTipPlace({ top: 600, bottom: 630, right: 219, height: 30 }, 240, tip, { width: 500, height: 900 }).left).toBe(212);
  });

  it("names a folded nav item just right of the nav, centred on it", () => {
    expect(railTipPlace({ top: 100, bottom: 138, right: 60, height: 38 }, 72, 900)).toEqual({ left: 82, top: 119 });
    expect(railTipPlace({ top: 0, bottom: 4, right: 60, height: 4 }, 72, 900).top).toBe(20);
  });
});

describe("the folded nav", () => {
  const memory = () => {
    const values = new Map<string, string>();
    return {
      values,
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };

  it("is remembered per browser and opens expanded by default", () => {
    const storage = memory();
    expect(readNavCollapsed(storage)).toBe(false);
    writeNavCollapsed(true, storage);
    expect(storage.values.get(NAV_COLLAPSED_KEY)).toBe("1");
    expect(readNavCollapsed(storage)).toBe(true);
    writeNavCollapsed(false, storage);
    expect(storage.values.has(NAV_COLLAPSED_KEY)).toBe(false);
    expect(readNavCollapsed(storage)).toBe(false);
  });

  it("still works where the browser refuses storage", () => {
    const refusing = {
      getItem: () => { throw new Error("SecurityError"); },
      setItem: () => { throw new Error("QuotaExceededError"); },
      removeItem: () => { throw new Error("SecurityError"); },
    };
    expect(readNavCollapsed(refusing)).toBe(false);
    expect(() => writeNavCollapsed(true, refusing)).not.toThrow();
    expect(readNavCollapsed(null)).toBe(false);
  });
});

it("keeps the compact menu choice separate from the saved desktop layout", () => {
  expect(navFolded(true, false, true)).toBe(true);
  expect(navFolded(false, false, true)).toBe(false);
  expect(navFolded(true, true, false)).toBe(false);
  expect(navFolded(false, true, false)).toBe(true);
});
