// Growth99 customization: what Home's V6 cards say, worked out from upstream's state (pure, so it is tested).
import type { Routine, RoutineRun } from "@/lib/routines";
import { occurrences } from "../automations/calendar-model";

const DAY = 86_400_000;

export function startOfToday(now = Date.now()): number {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/** "Good morning" until noon, "Good afternoon" until 6 PM, then "Good evening". */
export function greeting(now = new Date()): string {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** "3 bots are working right now, and 6 automations are waiting on you." */
export function homeSummary(working: number, stuck: number, waiting: number): string {
  const busy = working ? `${working} ${working === 1 ? "bot is" : "bots are"} working right now` : "No bot is working right now";
  if (waiting > stuck && stuck > 0) return busy + ". " + attentionSummary(stuck, waiting) + " need you.";
  const waits = stuck ? `${stuck} ${stuck === 1 ? "automation is" : "automations are"} waiting on you`
    : waiting ? `${waiting} ${waiting === 1 ? "thing is" : "things are"} waiting on you` : "nothing is waiting on you";
  return `${busy}, and ${waits}.`;
}

export function attentionSummary(stuck: number, total: number): string {
  if (!total) return "All caught up";
  if (!stuck) return "Waiting for your review";
  const other = total - stuck;
  return [
    stuck && (stuck === 1 ? "1 automation" : stuck + " automations"),
    other && (other === 1 ? "1 other item" : other + " other items"),
  ].filter(Boolean).join(" and ");
}

export interface RunsToday { total: number; finished: number; failed: number }

/** Runs that started (or were due) today: how many, how many finished, how many failed or were missed. */
export function runsToday(runs: readonly RoutineRun[], now = Date.now()): RunsToday {
  const from = startOfToday(now);
  const today = runs.filter((run) => (run.startedAt ?? run.scheduledFor) >= from && (run.startedAt ?? run.scheduledFor) < from + DAY && run.status !== "queued");
  return {
    total: today.length,
    finished: today.filter((run) => run.status === "completed").length,
    failed: today.filter((run) => run.status === "failed" || run.status === "missed").length,
  };
}

/** How many of `times` fall on each of the last `days` local days, oldest first, today last. */
export function perDay(times: readonly number[], days: number, now = Date.now()): number[] {
  const today = startOfToday(now);
  const counts = Array.from({ length: days }, () => 0);
  for (const at of times) {
    const back = Math.round((today - startOfToday(at)) / DAY);
    if (back >= 0 && back < days) counts[days - 1 - back]! += 1;
  }
  return counts;
}

export type TodayState = "failed" | "finished" | "next" | "scheduled" | "running";

export interface TodayItem { key: string; at: number; name: string; botId: string; state: TodayState }

const SHOWN = 6;

/** Today's scheduled runs in order: what already ran (finished or not), what runs next, then what is scheduled. */
export function todayTimeline(routines: readonly Routine[], runs: readonly RoutineRun[], now = Date.now()): TodayItem[] {
  const from = startOfToday(now);
  const items = occurrences(routines, from, from + DAY).flatMap(({ routine, at }): TodayItem[] => {
    if (!routine) return [];
    const run = runs.find((candidate) => candidate.routineId === routine.id && Math.abs(candidate.scheduledFor - at) < 60_000);
    if (!run && at < now) return [];
    const state: TodayState = !run ? "scheduled"
      : run.status === "completed" ? "finished"
      : run.status === "failed" || run.status === "missed" ? "failed"
      : run.status === "queued" ? "scheduled" : "running";
    return [{ key: `${routine.id}:${at}`, at, name: routine.name, botId: routine.botId, state }];
  });
  const next = items.findIndex((item) => item.state === "scheduled");
  if (next >= 0) items[next] = { ...items[next]!, state: "next" };
  const firstShown = Math.max(0, Math.min(next >= 0 ? next - 3 : items.length - SHOWN, items.length - SHOWN));
  return items.slice(firstShown, firstShown + SHOWN);
}

export const TODAY_WORD: Record<TodayState, string> = {
  failed: "Didn’t finish",
  finished: "Finished",
  next: "Up next",
  running: "Running now",
  scheduled: "Scheduled",
};
