import { describe, expect, it } from "vitest";

import type { UsageRow } from "../../../server/usage-ledger.ts";
import { botSeries, seriesIds } from "./insights.ts";

const row = (botId: string, at: string, costUsd: number): UsageRow => ({
  at, botId, botName: botId, threadId: "t", instanceId: "i", driverKind: "claudeAgent", model: "m", input: 100, output: 10, cachedInput: 40, costUsd, trigger: { kind: "owner" },
});

describe("bot trend series", () => {
  it("adds up each asked bot's spend and tokens per day, and nothing of other bots", () => {
    const rows = [row("a", "2026-11-02T10:00:00Z", 1), row("a", "2026-11-02T12:00:00Z", 2), row("a", "2026-11-03T10:00:00Z", 4), row("b", "2026-11-02T10:00:00Z", 8)];
    const series = botSeries(rows, ["a", "c"], { from: "2026-11-02", to: "2026-11-03" }, "UTC");
    expect(Object.keys(series)).toEqual(["a", "c"]);
    expect(series.a!.map((point) => [point.start, point.costUsd])).toEqual([["2026-11-02", 3], ["2026-11-03", 4]]);
    expect(series.a![0]!.tokens).toBe(220);
    expect(series.c!.map((point) => point.costUsd)).toEqual([0, 0]);
  });

  it("reads the asked bots once each, at most fifty", () => {
    expect(seriesIds(null)).toBeNull();
    expect(seriesIds("a, b,,a")).toEqual(["a", "b"]);
    expect(seriesIds(Array.from({ length: 60 }, (_, index) => `b${index}`).join(","))).toHaveLength(50);
  });
});
