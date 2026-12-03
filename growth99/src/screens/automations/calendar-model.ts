// Growth99 customization: what the Version 1 automations calendar draws. Each enabled schedule is laid over the shown
// days: a schedule that runs more often than hourly becomes one strip above the grid, and schedules due at the same
// minute share one block.
import type { CalendarCall } from "@/lib/calendar-calls";
import type { Routine, RoutineSchedule } from "@/lib/routines";
import { addDays, atLocalTime, packCalendarCollisions, startOfDay } from "@/lib/routine-calendar";
import { nextCronRuns } from "../../../../shared/routine-schedule";
import { dailyInstants, serverMinute } from "./zone";

export const HOUR_PX = 38;
const MINUTE = 60_000;
const BLOCK_PX = 22;
const GROUP_ROW_PX = 24;
const CRON_PER_DAY = 24;

export type Occurrence = { at: number; routine: Routine; call?: undefined } | { at: number; call: CalendarCall; routine?: undefined };

export interface CalendarBlock {
  id: string;
  at: number;
  entries: Occurrence[];
  top: number;
  height: number;
  column: number;
  columns: number;
}

type Interval = Extract<RoutineSchedule, { type: "interval" }>;

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

function insideWindow(schedule: Interval, at: number, serverZone: string | null): boolean {
  const date = new Date(at);
  const { minute, weekday } = serverZone ? serverMinute(at, serverZone) : { minute: date.getHours() * 60 + date.getMinutes(), weekday: date.getDay() };
  if (schedule.weekdays?.length && !schedule.weekdays.includes(weekday)) return false;
  if (!schedule.window) return true;
  const start = minutesOf(schedule.window.start), end = minutesOf(schedule.window.end);
  return start <= end ? minute >= start && minute <= end : minute >= start || minute <= end;
}

/** A schedule that runs more often than once an hour reads better as one line than as dozens of blocks. */
export function isFrequent(schedule: RoutineSchedule): boolean {
  if (schedule.type === "interval") return schedule.everyMinutes < 60;
  if (schedule.type === "cron") {
    const step = /^\*\/(\d+) \* \* \* \*$/.exec(schedule.expression.trim())?.[1];
    return step !== undefined && Number(step) < 60;
  }
  return false;
}

function occurrencesOf(routine: Routine, from: number, to: number, serverZone: string | null): number[] {
  const schedule = routine.schedule;
  if (schedule.type === "once") return schedule.at >= from && schedule.at < to ? [schedule.at] : [];
  if (schedule.type === "limit_reset") return routine.nextRunAt != null && routine.nextRunAt >= from && routine.nextRunAt < to ? [routine.nextRunAt] : [];
  if (schedule.type === "daily") {
    if (serverZone) return dailyInstants(schedule.time, schedule.weekdays, from, to, serverZone);
    const out: number[] = [];
    for (let day = startOfDay(from); day < to; day = addDays(day, 1)) {
      if (schedule.weekdays.includes(new Date(day).getDay())) out.push(atLocalTime(day, schedule.time));
    }
    return out.filter((at) => at >= from && at < to);
  }
  if (schedule.type === "interval") {
    const step = schedule.everyMinutes * MINUTE;
    const end = Math.min(to, schedule.endsAt ?? Infinity);
    const out: number[] = [];
    for (let at = schedule.anchorAt + Math.ceil((from - schedule.anchorAt) / step) * step; at < end; at += step) {
      if (insideWindow(schedule, at, serverZone)) out.push(at);
    }
    return out;
  }
  const out: number[] = [];
  for (let day = startOfDay(from); day < to; day = addDays(day, 1)) {
    const end = Math.min(to, addDays(day, 1));
    for (const at of nextCronRuns(schedule, Math.max(day, from) - 1, CRON_PER_DAY)) {
      if (at >= end) break;
      out.push(at);
    }
  }
  return out;
}

/** Each enabled schedule's times in [from, to). Its daily times and windows are on the server's clock (`serverZone`; null:
 * the viewer's own). */
export function occurrences(routines: readonly Routine[], from: number, to: number, serverZone: string | null = null): Occurrence[] {
  return routines
    .filter((routine) => routine.enabled && !isFrequent(routine.schedule))
    .flatMap((routine) => occurrencesOf(routine, from, to, serverZone).map((at) => ({ routine, at })))
    .sort((left, right) => left.at - right.at || left.routine.name.localeCompare(right.routine.name));
}

export const frequentRoutines = (routines: readonly Routine[]) => routines.filter((routine) => routine.enabled && isFrequent(routine.schedule));

const topOf = (at: number) => {
  const date = new Date(at);
  return Math.round(((date.getHours() * 60 + date.getMinutes()) / 60) * HOUR_PX) + 2;
};

/** One day's blocks: same-minute schedules merged, overlapping blocks side by side. */
export function dayBlocks(dayOccurrences: readonly Occurrence[]): CalendarBlock[] {
  const byKey = new Map<string, Occurrence[]>();
  for (const entry of dayOccurrences) {
    const key = entry.routine ? `${entry.at}` : `${entry.at}:call:${entry.call.id}`;
    byKey.set(key, [...(byKey.get(key) ?? []), entry]);
  }
  const blocks = [...byKey.values()].map((entries) => ({
    id: `${entries[0]!.at}:${entries.map((entry) => entry.routine?.id ?? entry.call?.id).join(",")}`,
    at: entries[0]!.at,
    entries,
    top: topOf(entries[0]!.at),
    height: Math.max(BLOCK_PX, entries.length > 1 ? entries.length * GROUP_ROW_PX : 0),
  }));
  const layout = packCalendarCollisions(blocks.map((block) => ({ id: block.id, at: block.at, durationMinutes: (block.height / HOUR_PX) * 60 })));
  return blocks.map((block) => ({ ...block, ...(layout.get(block.id) ?? { column: 0, columns: 1 }) }));
}

const STOP_WORDS = new Set(["a", "an", "and", "the", "for", "of", "to", "on", "in", "&", "-", "·"]);

/** The word that tells each schedule in a block apart: "Health, SSH, WordPress" for three "Daily …" checks. */
export function shortNames(names: readonly string[]): string[] {
  const words = names.map((name) => name.split(/\s+/).filter(Boolean));
  const inOthers = (word: string, index: number) => words.some((other, at) => at !== index && other.includes(word));
  return words.map((list, index) => list.find((word) => !inOthers(word, index) && !STOP_WORDS.has(word.toLowerCase())) ?? names[index]!);
}

export function groupTitle(routines: readonly Routine[]): string {
  const daily = routines.every((routine) => routine.schedule.type === "daily" && routine.schedule.weekdays.length === 7);
  return `${routines.length} ${daily ? "daily checks" : "automations"}`;
}

export function monthWeeks(month: number): number[][] {
  const first = new Date(month);
  first.setDate(1);
  const start = addDays(startOfDay(first.getTime()), -((first.getDay() + 6) % 7));
  const next = new Date(first);
  next.setMonth(first.getMonth() + 1);
  const weeks: number[][] = [];
  for (let week = start; week < next.getTime(); week = addDays(week, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(week, index)));
  }
  return weeks;
}
