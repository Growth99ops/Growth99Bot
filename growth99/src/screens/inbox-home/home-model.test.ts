import { describe, expect, it } from "vitest";

import type { Routine, RoutineRun } from "@/lib/routines";
import { greeting, homeSummary, runsToday, todayTimeline } from "./home-model";
import { runStrip } from "./inbox-model";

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
