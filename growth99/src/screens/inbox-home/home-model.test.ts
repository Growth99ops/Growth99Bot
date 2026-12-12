import { describe, expect, it } from "vitest";

import type { Routine, RoutineRun } from "@/lib/routines";
import { attentionSummary, greeting, homeSummary, perDay, runsToday, todayTimeline } from "./home-model";
import { runStrip, visibleSelection } from "./inbox-model";

const now = new Date(2026, 11, 4, 20, 0).getTime();
const at = (hour: number, minute = 0) => new Date(2026, 11, 4, hour, minute).getTime();
const run = (id: string, status: RoutineRun["status"], scheduledFor: number, routineId = "r1"): RoutineRun =>
  ({ id, routineId, routineName: routineId, status, scheduledFor, startedAt: scheduledFor } as RoutineRun);
const daily = (id: string, time: string): Routine =>
  ({ id, name: id, botId: "b", enabled: true, schedule: { type: "daily", time, weekdays: [0, 1, 2, 3, 4, 5, 6] } } as unknown as Routine);

describe("Home", () => {
  it("greets by the time of day and sums up what is going on", () => {
    expect(greeting(new Date(2026, 0, 1, 9))).toBe("Good morning");
    expect(greeting(new Date(2026, 0, 1, 19))).toBe("Good evening");
    expect(homeSummary(3, 6, 6)).toBe("3 bots are working right now, and 6 automations are waiting on you.");
    expect(homeSummary(0, 0, 0)).toBe("No bot is working right now, and nothing is waiting on you.");
  });

  it("counts today's runs, what finished and what failed", () => {
    const runs = [run("1", "completed", at(9)), run("2", "failed", at(10)), run("3", "missed", at(11)), run("4", "completed", at(9) - 86_400_000)];
    expect(runsToday(runs, now)).toEqual({ total: 3, finished: 1, failed: 2 });
  });

  it("lists today's runs in order: what ran, what runs next, then what is scheduled", () => {
    const routines = [daily("morning", "09:00"), daily("evening", "20:30"), daily("night", "23:00"), daily("never-ran", "12:00")];
    const items = todayTimeline(routines, [run("1", "failed", at(9), "morning")], now);
    expect(items.map((item) => [item.name, item.state])).toEqual([["morning", "failed"], ["evening", "next"], ["night", "scheduled"]]);
  });
});

describe("Inbox run strip", () => {
  it("says how many of the last runs finished and when they stopped finishing", () => {
    const runs = [run("4", "failed", at(16, 30)), run("3", "failed", at(16, 10)), run("2", "completed", at(15)), run("1", "completed", at(14))];
    const strip = runStrip(runs);
    expect(strip.runs.map((item) => item.ok)).toEqual([true, true, false, false]);
    expect(strip.stoppedAt).toBe(at(16, 10));
    expect(strip.label).toBe("2 of the last 4 runs finished; the last 2 did not");
    expect(runStrip([]).label).toBe("No runs yet");
  });
});

describe("perDay", () => {
  it("counts each local day, oldest first, and leaves out the future and older days", () => {
    const now = new Date(2026, 11, 7, 15, 0).getTime();
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();
    expect(perDay([at(7, 1), at(7, 14), at(6, 23), at(4, 9), at(1, 9), at(8, 9)], 4, now)).toEqual([1, 0, 1, 2]);
  });
});

it("accounts for the whole queue when bots and automations both need attention", () => {
  expect(attentionSummary(18, 24)).toBe("18 automations and 6 other items");
  expect(attentionSummary(1, 2)).toBe("1 automation and 1 other item");
  expect(attentionSummary(1, 1)).toBe("1 automation");
  expect(attentionSummary(0, 0)).toBe("All caught up");
  expect(homeSummary(0, 18, 24)).toContain("18 automations and 6 other items");
});

it("only keeps an inbox selection while the row is visible", () => {
  const key = (id: string) => id;
  expect(visibleSelection(["first", "second"], "second", key)).toBe("second");
  expect(visibleSelection(["first"], "second", key)).toBe("first");
  expect(visibleSelection([], "second", key)).toBeNull();
});
