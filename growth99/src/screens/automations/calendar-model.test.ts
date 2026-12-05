import { describe, expect, it } from "vitest";

import type { Routine, RoutineSchedule } from "@/lib/routines";
import { dayBlocks, frequentRoutines, groupTitle, HOUR_PX, monthWeeks, occurrences, rangeTitle, shortNames, slotFailed } from "./calendar-model";
import type { RoutineRun } from "@/lib/routines";

const routine = (id: string, name: string, schedule: RoutineSchedule, enabled = true) =>
  ({ id, name, schedule, enabled, botId: "bot", prompt: "", target: "bot", runOn: "maus", createdAt: 0, updatedAt: 0, nextRunAt: null }) as unknown as Routine;

const monday = new Date(2026, 10, 30).getTime();
const nextMonday = new Date(2026, 11, 7).getTime();
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 10, 30 + day, hours, minutes).getTime();
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

describe("automations calendar", () => {
  it("lays daily schedules on every matching day of the week", () => {
    const weekdays = routine("w", "Weekday report", { type: "daily", time: "09:30", weekdays: [1, 2, 3, 4, 5] });
    expect(occurrences([weekdays], monday, nextMonday).map((item) => item.at)).toEqual([0, 1, 2, 3, 4].map((day) => at(day, 9, 30)));
  });

  it("repeats an hourly or slower interval from its anchor, and leaves paused ones out", () => {
    const zoho = routine("z", "Check Zoho Desk", { type: "interval", everyMinutes: 240, anchorAt: at(0, 0, 37) });
    const paused = routine("p", "Paused", { type: "daily", time: "10:00", weekdays: EVERY_DAY }, false);
    const firstDay = occurrences([zoho, paused], monday, at(1, 0)).map((item) => new Date(item.at).getHours());
    expect(firstDay).toEqual([0, 4, 8, 12, 16, 20]);
  });

  it("leaves a schedule that runs more often than hourly off the grid", () => {
    const alerts = routine("a", "Alerts", { type: "interval", everyMinutes: 10, anchorAt: monday });
    const cron = routine("c", "Cron", { type: "cron", expression: "*/15 * * * *", timeZone: "UTC" } as RoutineSchedule);
    expect(frequentRoutines([alerts, cron]).map((item) => item.id)).toEqual(["a", "c"]);
    expect(occurrences([alerts, cron], monday, nextMonday)).toEqual([]);
  });

  it("merges schedules due at the same minute into one block on 40px hours", () => {
    const names = ["Daily Server Health & RCA Report", "Daily SSH Security Audit", "Daily WordPress Core Release Check"];
    const checks = names.map((name, index) => routine(`d${index}`, name, { type: "daily", time: "09:00", weekdays: EVERY_DAY }));
    const zoho = routine("z", "Check Zoho Desk", { type: "interval", everyMinutes: 240, anchorAt: at(0, 0, 37) });
    const blocks = dayBlocks(occurrences([...checks, zoho], monday, at(1, 0)));
    const nine = blocks.find((block) => block.entries.length === 3)!;
    expect(nine.top).toBe(9 * HOUR_PX + 2);
    expect(HOUR_PX).toBe(40);
    expect(nine.height).toBe(36);
    expect(groupTitle(checks)).toBe("3 daily checks");
    expect(shortNames(names)).toEqual(["Server", "SSH", "WordPress"]);
    expect(blocks.find((block) => new Date(block.at).getHours() === 12)!.height).toBe(32);
  });

  it("gives a month its whole weeks, Monday first", () => {
    const weeks = monthWeeks(new Date(2026, 11, 15).getTime());
    expect(weeks).toHaveLength(5);
    expect(new Date(weeks[0]![0]!).getDate()).toBe(30);
    expect(new Date(weeks[4]![6]!).getDate()).toBe(3);
  });

  it("titles the week and marks a past slot whose run did not finish", () => {
    expect(rangeTitle(monday, 7)).toBe("November 30 to December 6");
    expect(rangeTitle(nextMonday, 7)).toBe("December 7 to 13");
    expect(rangeTitle(at(1, 0), 1)).toBe("Tuesday, December 1");
    const slot = at(0, 9);
    const runs = [{ id: "r", status: "failed", manual: false, scheduledFor: slot, startedAt: slot + 30_000 }] as unknown as RoutineRun[];
    expect(slotFailed(runs, slot, at(1, 0))).toBe(true);
    expect(slotFailed(runs, at(0, 13), at(1, 0))).toBe(false);
    expect(slotFailed(runs, slot, slot - 1)).toBe(false);
  });
});
