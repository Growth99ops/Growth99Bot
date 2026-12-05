// Growth99 customization: what the V6 Automations list and side card say, in plain words: which group a row sits in,
// when it runs, how its last run went, its last runs as a strip, and which list filter it passes.
import { appStatusParts, appWhen, skippedToday } from "@/lib/app-automations";
import { automationStatus, capital, clock, latestRun, nextWhen, plainWhen, runLine, type Automation, type AutomationFix, type AutomationStatus } from "@/lib/automations";
import { partlyDone } from "@/lib/routine-display";
import { isCountedSkip, isRoutineProblemRun, type RoutineRun } from "@/lib/routines";
import type { AutomationsKind } from "./automations-filter";

export type Tone = "accent" | "danger" | "warning" | "neutral";

export type GroupKey = "needs-you" | "fine" | "paused" | "done";

export const GROUPS: readonly { key: GroupKey; title: string }[] = [
  { key: "needs-you", title: "Needs you" },
  { key: "fine", title: "Running fine" },
  { key: "paused", title: "Paused" },
  { key: "done", title: "Finished" },
];

export function groupOf(status: AutomationStatus): GroupKey {
  return status.state === "working" ? "fine" : status.state;
}

/** The V6 words for upstream's one fix: "Run again" where upstream says "Run now". */
export const FIX_LABEL: Record<AutomationFix, string> = {
  answer: "Answer",
  "sign-in": "Sign in",
  usage: "Check usage",
  edit: "Edit",
  run: "Run again",
  reconnect: "Reconnect",
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const runTime = (run: RoutineRun) => run.startedAt ?? run.scheduledFor ?? run.createdAt;
const dayStart = (at: number) => { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime(); };
const daysAgo = (at: number, now: number) => Math.round((dayStart(now) - dayStart(at)) / DAY);

const timeOfDay = (time: string, dropZeroMinutes: boolean) => {
  const [hours, minutes] = time.split(":").map(Number);
  const day = new Date();
  day.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return clock(day.getTime(), dropZeroMinutes);
};

export function whenText(automation: Automation): string {
  const schedule = automation.schedule;
  if (automation.kind === "schedule" && schedule) {
    const plain = plainWhen(schedule);
    return schedule.type === "daily" ? plain.replace(timeOfDay(schedule.time, true), timeOfDay(schedule.time, false)) : plain;
  }
  if (automation.appTrigger) return appWhen(automation.appTrigger);
  return "When another app calls it";
}

export function nextRunText(automation: Automation, status: AutomationStatus, now = Date.now()): string {
  if (status.state === "done") return "Finished";
  if (status.state === "paused") return "Paused";
  if (automation.appTrigger) {
    const parts = [...appStatusParts(automation.appTrigger, Boolean(latestRun(automation))), skippedToday(automation.appTrigger, now) ?? ""].filter(Boolean);
    return parts.length ? capital(parts.join(" · ")) : "Each time it happens";
  }
  if (automation.kind === "webhook") return "Each time it’s called";
  if (automation.nextRunAt != null) return capital(nextWhen(automation.nextRunAt, now)).replace(/^(Today|Tomorrow) /, "$1, ");
  if (automation.schedule?.type === "limit_reset") return "When the usage limit resets";
  return "Not scheduled";
}

/** "38 minutes ago", "today, 6:10 PM", "on Monday", "on Nov 3". */
export function agoText(at: number, now = Date.now()): string {
  const minutes = Math.round((now - at) / MINUTE);
  if (minutes >= 0 && minutes < 60) return minutes <= 1 ? "just now" : `${minutes} minutes ago`;
  const days = daysAgo(at, now);
  if (days <= 0) return `today, ${clock(at)}`;
  if (days === 1) return `yesterday, ${clock(at)}`;
  if (days < 7) return `on ${new Date(at).toLocaleDateString("en-US", { weekday: "long" })}`;
  return `on ${new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}

/** A run's time in the side card: "Today 4:37 PM", "Yesterday 4:37 PM", "Mon 4:37 PM", "Nov 3, 4:37 PM". */
export function runWhen(at: number, now = Date.now()): string {
  const days = daysAgo(at, now);
  if (days <= 0) return `Today ${clock(at)}`;
  if (days === 1) return `Yesterday ${clock(at)}`;
  if (days < 7) return `${new Date(at).toLocaleDateString("en-US", { weekday: "short" })} ${clock(at)}`;
  return `${new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${clock(at)}`;
}

/** The run's own runs, newest first, that count: neither queued nor a row of skipped occurrences. */
export const settledRuns = (automation: Pick<Automation, "runs">): RoutineRun[] =>
  automation.runs.filter((run) => run.status !== "queued" && !isCountedSkip(run));

export function failureStreak(automation: Pick<Automation, "runs">): number {
  let streak = 0;
  for (const run of settledRuns(automation)) {
    if (run.status === "cancelled") continue;
    if (!isRoutineProblemRun(run)) break;
    streak += 1;
  }
  return streak;
}

export interface LastRun {
  tone: Tone;
  text: string;
}

const NEEDS_YOU_WORDS: Record<AutomationFix, string> = {
  answer: "Waiting for your answer",
  "sign-in": "Signed out",
  usage: "Out of credit",
  edit: "Ran out of time",
  run: "Didn’t finish",
  reconnect: "Needs reconnecting",
};

/** The Last run cell: a dot's tone and one short line ("Didn’t finish 229 times", "Finished today, 6:10 PM"). */
export function lastRunOf(automation: Automation, status: AutomationStatus, pausedAt?: number, now = Date.now()): LastRun {
  if (status.state === "needs-you") {
    const streak = failureStreak(automation);
    if (status.fix === "run" && streak >= 2) return { tone: "danger", text: `Didn’t finish ${streak} times` };
    return { tone: "danger", text: status.fix ? NEEDS_YOU_WORDS[status.fix] : plainReason(status.reason) };
  }
  if (status.state === "paused") return { tone: "neutral", text: pausedAt ? `Paused on ${new Date(pausedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}` : "Paused" };
  if (status.state === "done") return { tone: "neutral", text: "Its time has passed" };
  const latest = latestRun(automation);
  if (automation.checkedAt !== undefined && (!latest || automation.checkedAt >= (latest.finishedAt ?? runTime(latest)))) {
    return { tone: "accent", text: `Nothing new, checked ${agoText(automation.checkedAt, now)}` };
  }
  if (!latest) return { tone: "neutral", text: automation.nextRunAt != null ? `First run ${nextWhen(automation.nextRunAt, now)}` : "Not run yet" };
  const at = latest.finishedAt ?? runTime(latest);
  if (latest.status === "running" || latest.status === "queued") return { tone: "accent", text: "Running now" };
  if (latest.status === "waiting") return { tone: "neutral", text: "Waiting on its team" };
  if (latest.status === "cancelled") return { tone: "neutral", text: `Stopped ${agoText(at, now)}` };
  if (partlyDone(latest)) return { tone: "warning", text: `Partly done ${agoText(at, now)}` };
  if (latest.status === "completed") return { tone: "accent", text: `Finished ${agoText(at, now)}` };
  return { tone: "danger", text: `Didn’t finish ${agoText(at, now)}` };
}

/** "It's out of credit or hit a usage limit." reads "Out of credit or hit a usage limit". */
export function plainReason(reason: string | undefined): string {
  const text = (reason ?? "").replace(/^It(?:'s|’s| is)\s+/, "").replace(/^It\s+/, "").replace(/\.$/, "").replace(/'/g, "’");
  return text.charAt(0).toLocaleUpperCase("en-US") + text.slice(1);
}

/** The side card's sentence under "Needs you": upstream's reason, with the failure count when it repeats. */
export function needsYouSentence(automation: Automation, status: AutomationStatus): string {
  const streak = failureStreak(automation);
  const reason = (status.reason ?? "").replace(/'/g, "’");
  if (status.fix === "run" && streak >= 2) {
    const latest = settledRuns(automation).find(isRoutineProblemRun);
    const why = latest ? runLine(latest).text.replace(/\.$/, "") : "";
    return `It didn’t finish the last ${streak} runs.${why ? ` ${why}.` : ""}`;
  }
  return reason;
}

export function durationText(run: Pick<RoutineRun, "startedAt" | "finishedAt">): string {
  if (run.startedAt == null || run.finishedAt == null || run.finishedAt < run.startedAt) return "";
  const seconds = Math.round((run.finishedAt - run.startedAt) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  return minutes % 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${Math.floor(minutes / 60)}h`;
}

export type StripMark = "ok" | "failed" | "partial" | "other";

export interface RunStripModel {
  /** Oldest first, as the strip reads left to right. */
  marks: StripMark[];
  finished: number;
  failed: number;
  title: string;
  summary: string;
  label: string;
}

export function stripMark(run: RoutineRun): StripMark {
  if (partlyDone(run)) return "partial";
  if (run.status === "completed") return "ok";
  if (isRoutineProblemRun(run)) return "failed";
  return "other";
}

/** "Last 10 runs · 6 finished, 4 didn’t", read aloud as "6 of the last 10 runs finished, the last 4 did not". */
export function runStrip(automation: Pick<Automation, "runs">, size = 10): RunStripModel | null {
  const runs = settledRuns(automation).filter((run) => run.status !== "running" && run.status !== "waiting").slice(0, size);
  if (runs.length === 0) return null;
  const marks = runs.map(stripMark).reverse();
  const finished = marks.filter((mark) => mark === "ok" || mark === "partial").length;
  const failed = marks.filter((mark) => mark === "failed").length;
  let trailing = 0;
  for (let index = marks.length - 1; index >= 0 && marks[index] === "failed"; index -= 1) trailing += 1;
  const count = runs.length;
  const title = count === 1 ? "Last run" : `Last ${count} runs`;
  const summary = [finished ? `${finished} finished` : "", failed ? `${failed} didn’t` : ""].filter(Boolean).join(", ") || "None finished";
  const spoken = `${finished} of the last ${count === 1 ? "run" : `${count} runs`} finished${trailing ? `, the last ${trailing === 1 ? "one" : trailing} did not` : ""}`;
  return { marks, finished, failed, title, summary, label: spoken };
}

/** A run's one line in the side card: "Didn’t finish. Model not available", or what it reported. */
export function runText(run: RoutineRun, now = Date.now()): string {
  const line = runLine(run, now);
  if (line.mark === "✗" && isRoutineProblemRun(run)) return `Didn’t finish. ${line.text.replace(/\.$/, "")}`;
  return line.text;
}

export const needsAttention = (automation: Automation): boolean =>
  automationStatus(automation).state === "needs-you" || automation.runs.some((run) => isRoutineProblemRun(run) && !run.seenAt);

export function kindPasses(automation: Automation, kind: AutomationsKind): boolean {
  if (kind === "scheduled") return automation.kind === "schedule";
  if (kind === "triggered") return automation.kind !== "schedule";
  if (kind === "attention") return needsAttention(automation);
  return true;
}

export function searchPasses(automation: Automation, botName: string, query: string): boolean {
  const words = query.trim().toLocaleLowerCase("en-US").split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = `${automation.name} ${automation.instructions} ${botName} ${whenText(automation)}`.toLocaleLowerCase("en-US");
  return words.every((word) => text.includes(word));
}
