// Growth99 customization: what the V6 automations calendar draws. Each enabled schedule is laid over the shown days on
// 40px hours: a schedule that runs more often than hourly is left off the grid with a note above it, schedules due at
// the same minute share one block, and a past block whose run did not finish is marked.
import type { CalendarCall } from "@/lib/calendar-calls";
import { isRoutineProblemRun, type Routine, type RoutineRun, type RoutineSchedule } from "@/lib/routines";
import { addDays, atLocalTime, packCalendarCollisions, startOfDay } from "@/lib/routine-calendar";
import { nextCronRuns } from "../../../../shared/routine-schedule";

export const HOUR_PX = 40;
const MINUTE = 60_000;
const BLOCK_PX = 32;
const GROUP_BLOCK_PX = 36;
/** How far from its slot a scheduled run may start and still be that slot's run. */
const SAME_SLOT = 15 * MINUTE;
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

function insideWindow(schedule: Interval, at: number): boolean {
  if (schedule.weekdays?.length && !schedule.weekdays.includes(new Date(at).getDay())) return false;
  if (!schedule.window) return true;
  const date = new Date(at);
  const minute = date.getHours() * 60 + date.getMinutes();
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

function occurrencesOf(routine: Routine, from: number, to: number): number[] {
  const schedule = routine.schedule;
  if (schedule.type === "once") return schedule.at >= from && schedule.at < to ? [schedule.at] : [];
  if (schedule.type === "event") return [];
  if (schedule.type === "limit_reset") return routine.nextRunAt != null && routine.nextRunAt >= from && routine.nextRunAt < to ? [routine.nextRunAt] : [];
  if (schedule.type === "daily") {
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
      if (insideWindow(schedule, at)) out.push(at);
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

export function occurrences(routines: readonly Routine[], from: number, to: number): Occurrence[] {
  return routines
    .filter((routine) => routine.enabled && !isFrequent(routine.schedule))
    .flatMap((routine) => occurrencesOf(routine, from, to).map((at) => ({ routine, at })))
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
    height: entries.length > 1 ? GROUP_BLOCK_PX : BLOCK_PX,
  }));
  const layout = packCalendarCollisions(blocks.map((block) => ({ id: block.id, at: block.at, durationMinutes: (block.height / HOUR_PX) * 60 })));
  return blocks.map((block) => ({ ...block, ...(layout.get(block.id) ?? { column: 0, columns: 1 }) }));
}

/** A past slot whose run went wrong: its own run, or the one that started within a few minutes of it. */
export function slotFailed(runs: readonly RoutineRun[], at: number, now = Date.now()): boolean {
  if (at > now) return false;
  const run = runs.find((candidate) => !candidate.manual && (candidate.scheduledFor === at || Math.abs((candidate.startedAt ?? candidate.scheduledFor) - at) <= SAME_SLOT));
  return Boolean(run && isRoutineProblemRun(run));
}

/** "November 30 to December 6", "December 7 to 13", or one day: "Tuesday, December 1". */
export function rangeTitle(start: number, days: number): string {
  const first = new Date(start);
  if (days === 1) return first.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const last = new Date(start);
  last.setDate(last.getDate() + days - 1);
  const month = (date: Date) => date.toLocaleDateString("en-US", { month: "long" });
  const end = first.getMonth() === last.getMonth() ? `${last.getDate()}` : `${month(last)} ${last.getDate()}`;
  return `${month(first)} ${first.getDate()} to ${end}`;
}

const STOP_WORDS = new Set(["a", "an", "and", "the", "for", "of", "to", "on", "in", "&", "-", "·"]);

/** The word that tells each schedule in a block apart: "Health, SSH, WordPress" for three "Daily …" checks. */
export function shortNames(names: readonly string[]): string[] {
  const words = names.map((name) => name.split(/\s+/).filter(Boolean));
  const shared = new Set(words[0]?.filter((word) => words.every((other) => other.includes(word))));
  return words.map((list, index) => list.find((word) => !shared.has(word) && !STOP_WORDS.has(word.toLowerCase())) ?? names[index]!);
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
