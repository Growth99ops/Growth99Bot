import { describe, expect, it } from "vitest";
import type { InstanceInfo } from "@/state/store";
import type { InsightBucket, InsightEntry, UsageInsights } from "../../../../shared/usage-insights";
import { connectorStops, departmentStatus } from "./Growth99TeamMap";
import { byLeastLeft, pillOf, resetLine, summarize } from "./LimitCards";
import { windowsLine, type Meter } from "./limits-left";
import { ringDash } from "./RingGauge";
import { startedText } from "./TeamBotCard";
import { averagePer, axisLabels, busiest, changeText, compareText, leaders, speedText, stepOf } from "./usage-spend";
import { waitingReason } from "./WaitingOnLimit";

const bucket = (start: string, costUsd: number, turns = 1): InsightBucket => ({
  start, costUsd, turns, input: 10, cachedInput: 0, output: 5, reasoning: 0, unpriced: 0, errors: 0, durationMs: 0, timedTurns: 0, models: {}, modelCosts: {},
});
const entry = (key: string, costUsd: number): InsightEntry => ({
  key, label: key, costUsd, turns: 1, input: 1, cachedInput: 0, output: 1, reasoning: 0, errors: 0, durationMs: 0, timedTurns: 0,
});

describe("Usage spend words", () => {
  it("says how the period compares with the one before", () => {
    expect(changeText(560.21, 146.7, 30, "cost")).toBe("282% more than the 30 days before.");
    expect(changeText(50, 100, 7, "cost")).toBe("50% less than the 7 days before.");
    expect(changeText(10, 10, 1, "tokens")).toBe("About the same as the day before.");
    expect(changeText(10, 0, 30, "cost")).toBeNull();
  });

  it("finds the busiest day and the daily average over every day", () => {
    const buckets = [bucket("2026-11-25", 12), bucket("2026-11-26", 35.02), bucket("2026-11-27", 35.02)];
    expect(busiest(buckets, "cost")?.start).toBe("2026-11-26");
    expect(busiest([bucket("2026-11-25", 0)], "cost")).toBeNull();
    const data = { unit: "day", buckets, totals: { costUsd: 90, days: 30 } } as unknown as UsageInsights;
    expect(averagePer(data, "cost")).toBe(3);
    expect(stepOf({ unit: "day", buckets: [bucket("2026-11", 1)] })).toBe("month");
    expect(stepOf({ unit: "hour", buckets: [] })).toBe("hour");
  });

  it("labels five evenly spaced bars, first and last included", () => {
    expect(axisLabels(30)).toEqual([0, 7, 15, 22, 29]);
    expect(axisLabels(3)).toEqual([0, 1, 2]);
    expect(axisLabels(0)).toEqual([]);
  });

  it("keeps the top bots and adds up the rest", () => {
    const result = leaders([entry("a", 1), entry("b", 5), entry("c", 3), entry("d", 0)], "cost", 2);
    expect(result.top.map((leader) => leader.key)).toEqual(["b", "c"]);
    expect(result).toMatchObject({ others: 1, restValue: 1, total: 3 });
  });

  it("compares cost per turn and turn time with the period before", () => {
    expect(compareText(0.045, 0.03, (value) => `$${value}`)).toBe("Up from $0.03");
    expect(compareText(0.02, 0.03, (value) => `$${value}`)).toBe("Down from $0.03");
    expect(compareText(1, null, String)).toBeNull();
    expect(speedText(41_000, 47_000)).toBe("6s faster");
    expect(speedText(50_000, 47_000)).toBe("3s slower");
  });
});

describe("Usage limit cards", () => {
  const account = (id: string): InstanceInfo => ({ instanceId: id, driverKind: "antigravityAgent", snapshot: { state: "available" } } as unknown as InstanceInfo);
  const meter = (left: number, resetsAt: string | null = null): Meter => ({ section: null, label: "5-hour", left, resetsAt });

  it("sums a pool up across its accounts and counts those at their limit", () => {
    const meters: Record<string, Meter[]> = { a: [meter(80)], b: [meter(3)], c: [meter(0)] };
    const card = summarize({ key: "antigravityAgent", driverKind: "antigravityAgent", label: "Antigravity (Google)", accounts: [account("a"), account("b"), account("c")] },
      (instance) => meters[instance.instanceId] ?? []);
    expect(card.low?.left).toBe(28);
    expect(card.accounts.map(({ low }) => low?.left)).toEqual([80, 3, 0]);
    expect(card.atLimit).toBe(2);
    expect(pillOf(card)).toEqual({ tone: "warning", text: "2 of 3 at limit" });
  });

  it("says a pool is out only when every account is", () => {
    const card = summarize({ key: "antigravityAgent", driverKind: "antigravityAgent", label: "Antigravity (Google)", accounts: [account("a"), account("b")] },
      () => [meter(2)]);
    expect(pillOf(card)).toEqual({ tone: "danger", text: "2 of 2 at limit" });
  });

  it("puts the provider with the least left first and those without limits last", () => {
    const make = (key: string, left: number | null) => ({ group: { key, driverKind: key, label: key, accounts: [] }, low: left === null ? undefined : { ...meter(left), accounts: 1, atLimit: 0 }, windows: [], accounts: [], atLimit: 0 });
    expect(byLeastLeft([make("none", null), make("high", 90), make("low", 12)]).map((card) => card.group.key)).toEqual(["low", "high", "none"]);
    expect(pillOf(make("high", 90))).toEqual({ tone: "ok", text: "Healthy" });
    expect(pillOf(make("low", 12))).toEqual({ tone: "warning", text: "Running low" });
    expect(pillOf(make("none", null)).tone).toBe("idle");
  });

  it("keeps every window of a pool and of each account, not only the tightest", () => {
    const card = summarize({ key: "antigravityAgent", driverKind: "antigravityAgent", label: "Antigravity (Google)", accounts: [account("a"), account("b")] },
      (instance) => instance.instanceId === "a"
        ? [{ section: "Gemini", label: "5-hour", left: 90, resetsAt: null }, { section: "Gemini", label: "Weekly", left: 40, resetsAt: null }]
        : [{ section: "Gemini", label: "5-hour", left: 70, resetsAt: null }, { section: "Gemini", label: "Weekly", left: 100, resetsAt: null }]);
    expect(card.windows.map((window) => `${window.label} ${window.left}`)).toEqual(["5-hour 80", "Weekly 70"]);
    expect(card.accounts[0]!.meters).toHaveLength(2);
    expect(windowsLine(card.accounts[0]!.meters)).toBe("5-hour 90% · Weekly 40%");
    expect(windowsLine([{ section: "Gemini", label: "Weekly", left: 5, resetsAt: null }, { section: null, label: "5-hour", left: 50, resetsAt: null }])).toBe("Gemini · Weekly 5% · 5-hour 50%");
  });

  it("says when the tightest limit resets", () => {
    const now = Date.parse("2026-12-06T10:00:00");
    expect(resetLine(meter(40, new Date(now + (2 * 60 + 14) * 60_000).toISOString()), now)).toMatch(/^Resets at \d{1,2}:\d\d.*, in 2h 14m$/u);
    expect(resetLine(meter(40, null), now)).toBeNull();
  });

  it("draws the ring as the share left", () => {
    expect(ringDash(38, 140)).toEqual({ radius: 64, dash: "152.8 402.1" });
    expect(ringDash(150, 124).dash.split(" ")[0]).toBe(ringDash(100, 124).dash.split(" ")[1]);
  });

  it("says why a bot is waiting", () => {
    const bot = { id: "b", modelSelection: { instanceId: "claude-2", model: "m" } };
    const limit = { engine: "claude-2", name: "Claude account 2", driver: "claude", window: null, usedPercent: 100, resetsAt: null, blocked: true } as const;
    expect(waitingReason(bot, false, [limit])).toBe("Claude account 2 is at its limit");
    expect(waitingReason(bot, true, [])).toBe("Out of credit or at a usage limit");
    expect(waitingReason(bot, false, [])).toBe("Usage limit reached");
  });
});

describe("Team map", () => {
  it("sums a department's bots up in words", () => {
    expect(departmentStatus(["working", "working", "idle"])).toEqual([{ tone: "working", text: "2 working" }]);
    expect(departmentStatus(["working", "needs-you", "needs-you", "needs-you"]).map((part) => part.text)).toEqual(["1 working", "3 need you"]);
    expect(departmentStatus(["needs-you"]).map((part) => part.text)).toEqual(["1 needs you"]);
    expect(departmentStatus(["idle", "idle"])).toEqual([{ tone: "idle", text: "All idle" }]);
  });

  it("joins the line from you to the centre of every column", () => {
    expect(connectorStops(4)).toEqual([12.5, 37.5, 62.5, 87.5]);
    expect(connectorStops(1)).toEqual([50]);
  });

  it("says when a bot started its work", () => {
    const now = 1_000_000_000;
    expect(startedText(now - 12 * 60_000, now)).toBe("started 12 minutes ago");
    expect(startedText(now - 30_000, now)).toBe("started just now");
    expect(startedText(null, now)).toBeNull();
  });
});
