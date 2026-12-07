import { describe, expect, it } from "vitest";

import { atLimitText, combineAccounts, windowsOf, type LimitWindow } from "./limits-combined.ts";

const NOW = Date.parse("2026-12-07T10:00:00Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();
const weekly = (left: number, resetsAt: string | null = null): LimitWindow => ({ section: "Gemini", label: "Weekly", left, resetsAt });
const fiveHour = (left: number, resetsAt: string | null = null): LimitWindow => ({ section: "Gemini", label: "5-hour", left, resetsAt });

describe("a provider's limits across its accounts", () => {
  it("averages each window over the accounts: 100, 100, 100 and 0 leave 75%", () => {
    const combined = combineAccounts([[weekly(100)], [weekly(100)], [weekly(100)], [weekly(0)]], NOW);
    expect(combined.low).toMatchObject({ label: "Weekly", left: 75, accounts: 4, atLimit: 1 });
    expect(combined).toMatchObject({ accounts: 4, reporting: 4, atLimit: 1 });
    expect(atLimitText(combined)).toBe("1 of 4 at limit");
  });

  it("makes the tightest combined window the headline, not the tightest account", () => {
    const combined = combineAccounts([
      [fiveHour(99), weekly(93)],
      [weekly(0)],
      [fiveHour(93), weekly(67)],
      [weekly(100)],
      [fiveHour(96), weekly(99)],
    ], NOW);
    expect(combined.windows.map((window) => [window.label, window.left, window.accounts])).toEqual([["5-hour", 96, 3], ["Weekly", 72, 5]]);
    expect(combined.low?.label).toBe("Weekly");
    expect(combined.atLimit).toBe(1);
  });

  it("leaves an account that shares no limits out of every average, and counts it", () => {
    const combined = combineAccounts([[weekly(40)], [], [weekly(60)]], NOW);
    expect(combined.low?.left).toBe(50);
    expect(combined).toMatchObject({ accounts: 3, reporting: 2, atLimit: 0 });
    expect(atLimitText(combined)).toBeNull();
  });

  it("resets at the soonest limited account, else the soonest of all, never a time already past", () => {
    const limited = combineAccounts([[weekly(80, at(2))], [weekly(3, at(30))], [weekly(0, at(20))], [weekly(1, at(-1))]], NOW);
    expect(limited.low?.resetsAt).toBe(at(20));
    const healthy = combineAccounts([[weekly(80, at(9))], [weekly(70, at(4))]], NOW);
    expect(healthy.low?.resetsAt).toBe(at(4));
    expect(combineAccounts([[weekly(80, at(-3))]], NOW).low?.resetsAt).toBeNull();
  });

  it("is the account itself for a single account, and nothing for none", () => {
    const one = combineAccounts([[fiveHour(62, at(1)), weekly(9, at(50))]], NOW);
    expect(one.low).toEqual({ section: "Gemini", label: "Weekly", left: 9, resetsAt: at(50), accounts: 1, atLimit: 0 });
    expect(atLimitText(combineAccounts([[weekly(2)]], NOW))).toBe("At limit");
    expect(combineAccounts([], NOW)).toEqual({ windows: [], low: undefined, accounts: 0, reporting: 0, atLimit: 0 });
  });

  it("reads a plan-usage row's windows as what is left", () => {
    const closed = { available: false, remainingPercent: null, usedPercent: null, resetsAt: null };
    expect(windowsOf({
      fiveHour: { available: true, remainingPercent: null, usedPercent: 38.4, resetsAt: null },
      weekly: closed,
      extra: [],
      models: [{ name: "Gemini", windows: [{ label: "Weekly", remainingPercent: 0.4, usedPercent: 99.6, resetsAt: null }] }],
    })).toEqual([
      { section: null, label: "5-hour", left: 62, resetsAt: null },
      { section: "Gemini", label: "Weekly", left: 0, resetsAt: null },
    ]);
  });
});
