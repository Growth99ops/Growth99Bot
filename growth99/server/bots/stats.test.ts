import { describe, expect, it } from "vitest";

import type { UsageRow } from "../../../server/usage-ledger.ts";
import { botStats } from "./stats.ts";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const DAY = 86_400_000;

function row(daysAgo: number, patch: Partial<UsageRow> = {}): UsageRow {
  const at = new Date(NOW - daysAgo * DAY).toISOString();
  return {
    at, botId: "site", botName: "Site Review", threadId: "t", instanceId: "claude", driverKind: "claudeAgent", model: "sonnet",
    input: 1, output: 1, costUsd: 1, trigger: { kind: "user" }, ...patch,
  };
}

const timed = (daysAgo: number, seconds: number, patch: Partial<UsageRow> = {}) => {
  const started = NOW - daysAgo * DAY;
  return row(daysAgo, { startedAt: new Date(started).toISOString(), endedAt: new Date(started + seconds * 1000).toISOString(), ...patch });
};

describe("botStats", () => {
  it("counts this week's turns, how many finished, and the average turn against last week", () => {
    const stats = botStats([
      timed(1, 40, { outcome: { status: "ok" } }),
      timed(2, 42, { outcome: { status: "ok" } }),
      timed(3, 41, { outcome: { status: "error" } }),
      timed(9, 47),
      timed(10, 47),
    ], "site", NOW);
    expect(stats.runsThisWeek).toBe(3);
    expect(stats.finishedPercent).toBe(67);
    expect(stats.averageTurnMs).toBe(41_000);
    expect(stats.averageTurnLastWeekMs).toBe(47_000);
  });

  it("counts a turn that ran on two models once, with both models' spend", () => {
    const turn = { turnId: "turn-1", trigger: { kind: "bot", botId: "chief" } } as const;
    const stats = botStats([timed(1, 40, { ...turn, model: "opus", costUsd: 2 }), timed(1, 40, { ...turn, model: "haiku", costUsd: 1 })], "site", NOW);
    expect(stats).toMatchObject({ runsThisWeek: 1, handoffsIn: 1, spend30Usd: 3 });
  });

  it("counts work other bots handed it in 30 days and names who handed most", () => {
    const stats = botStats([
      row(1, { trigger: { kind: "bot", botId: "chief" } }),
      row(5, { trigger: { kind: "bot", botId: "chief" } }),
      row(6, { trigger: { kind: "bot", botId: "ted" } }),
      row(40, { trigger: { kind: "bot", botId: "ted" } }),
      row(2, { trigger: { kind: "bot", botId: "site" } }),
    ], "site", NOW);
    expect(stats.handoffsIn).toBe(3);
    expect(stats.topSenderId).toBe("chief");
  });

  it("sums its spend in 30 days and its share of everyone's", () => {
    const stats = botStats([row(1, { costUsd: 3 }), row(2, { costUsd: null }), row(3, { botId: "other", costUsd: 7 }), row(45, { costUsd: 100 })], "site", NOW);
    expect(stats.spend30Usd).toBe(3);
    expect(stats.spendSharePercent).toBe(30);
  });

  it("says nothing it cannot know", () => {
    const stats = botStats([], "site", NOW);
    expect(stats).toMatchObject({ runsThisWeek: 0, finishedPercent: null, averageTurnMs: null, spendSharePercent: null, topSenderId: null });
  });
});
