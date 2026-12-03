// Growth99 customization: what one row of the Automations list says, in plain words: when it happens (in the viewer's
// time zone), when it happens next, how it went last time, which list tab it belongs to, and the list's sort orders.
import { appStatusParts, appWhen, skippedToday } from "@/lib/app-automations";
import { automationStatus, capital, clock, lastWhen, latestRun, nextWhen, orderAutomations, plainWhen, runLine, type Automation, type AutomationStatus } from "@/lib/automations";
import { partlyDone } from "@/lib/routine-display";
import type { RoutineRun } from "@/lib/routines";
import type { AutomationFix } from "./automation-fix";
import type { AutomationsKind } from "./automations-filter";
import { viewerSchedule } from "./zone";

export type Tone = "success" | "danger" | "warning" | "accent" | "neutral";

export interface LastRun {
  tone: Tone;
  label: string;
  /** When it happened: "Today 9:02 AM". Empty before the first time. */
  when: string;
  /** Its one-line result or reason, for the tooltip. */
  text: string;
}

const timeOfDay = (time: string, dropZeroMinutes: boolean) => {
  const [hours, minutes] = time.split(":").map(Number);
  const day = new Date();
  day.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return clock(day.getTime(), dropZeroMinutes);
};

const runTime = (run: RoutineRun) => run.startedAt ?? run.scheduledFor ?? run.createdAt;

/** "Every day at 5:30 AM": the schedule on the viewer's clock, though the server keeps it on its own. */
export function whenText(automation: Automation, serverZone: string | null = null): string {
  if (automation.kind === "schedule" && automation.schedule) {
    const plain = plainWhen(automation.schedule);
    const schedule = viewerSchedule(automation.schedule, serverZone);
    return schedule.type === "daily" ? plain.replace(timeOfDay(schedule.time, true), timeOfDay(schedule.time, false)) : plain;
  }
  if (automation.appTrigger) return appWhen(automation.appTrigger);
  return "When another app sends something";
}

export function nextRunText(automation: Automation, status: AutomationStatus, now = Date.now(), fix: AutomationFix | null = null): string {
  if (fix?.paused) return fix.fixed ? "Paused" : "Not until fixed";
  if (status.state === "done") return "Finished";
  if (status.state === "paused") return "Paused";
  if (automation.appTrigger) {
    const parts = [...appStatusParts(automation.appTrigger, Boolean(latestRun(automation))), skippedToday(automation.appTrigger, now) ?? ""].filter(Boolean);
    return parts.length ? capital(parts.join(" · ")) : "Each time it happens";
  }
  if (automation.kind === "webhook") return "Each time it’s called";
  if (automation.nextRunAt != null) return capital(nextWhen(automation.nextRunAt, now));
  if (automation.schedule?.type === "limit_reset") return "When the usage limit resets";
  return "Not set";
}

export function lastRunOf(automation: Automation, now = Date.now()): LastRun {
  const latest = latestRun(automation);
  if (automation.checkedAt !== undefined && (!latest || automation.checkedAt >= (latest.finishedAt ?? runTime(latest)))) {
    return { tone: "neutral", label: "Nothing new", when: capital(lastWhen(automation.checkedAt, now)), text: "Checked and found nothing new" };
  }
  if (!latest) return { tone: "neutral", label: "Not yet", when: "", text: "" };
  const line = runLine(latest, now);
  const result = (tone: Tone, label: string): LastRun => ({ tone, label, when: line.when, text: line.text });
  if (latest.status === "running" || latest.status === "queued") return result("accent", "Working");
  if (latest.status === "waiting") return line.mark === "!" ? result("warning", "Needs an answer") : result("neutral", "Waiting on team");
  if (latest.status === "cancelled") return result("neutral", "Stopped");
  if (partlyDone(latest)) return result("warning", "Partly done");
  if (latest.status === "completed") return result("success", "Done");
  if (latest.status === "missed") return result("danger", "Missed");
  return result("danger", "Failed");
}

/** Needs the person now: a fix only they can make, or upstream's "Needs you" (a question, a failure streak). One test for
 * the banner, the Needs you tab and its count. */
export function needsAttention(automation: Automation, fix: AutomationFix | null = null, changedSinceFailure = false): boolean {
  if (fix !== null) return !fix.fixed;
  const status = automationStatus(automation);
  return status.state === "needs-you" && !(changedSinceFailure && status.fix === "run");
}

export function kindPasses(automation: Automation, kind: AutomationsKind, fix: AutomationFix | null = null, changedSinceFailure = false): boolean {
  if (kind === "scheduled") return automation.kind === "schedule";
  if (kind === "triggered") return automation.kind !== "schedule";
  if (kind === "attention") return needsAttention(automation, fix, changedSinceFailure);
  return true;
}

export type AutomationsSort = "status" | "name" | "next" | "result";

export const SORT_LABEL: Record<AutomationsSort, string> = { status: "Needs you first", name: "Name", next: "Next time", result: "Last result" };

const RESULT_RANK: Record<Tone, number> = { danger: 0, warning: 1, accent: 2, neutral: 3, success: 4 };

const titleOf = (automation: Automation) => automation.name.trim().toLocaleLowerCase();

/** Needs you first (upstream's order, with automations that need a fix on top), by name, by next time, or by last result
 * (failed first, then partly done, working, not yet, done). */
export function sortAutomations<T extends Automation>(automations: readonly T[], sort: AutomationsSort, fixOf: (automation: T) => AutomationFix | null = () => null, now = Date.now()): T[] {
  const byName = (left: T, right: T) => titleOf(left).localeCompare(titleOf(right));
  if (sort === "name") return [...automations].sort(byName);
  if (sort === "next") return [...automations].sort((left, right) => (left.nextRunAt ?? Infinity) - (right.nextRunAt ?? Infinity) || byName(left, right));
  if (sort === "result") return [...automations].sort((left, right) => RESULT_RANK[lastRunOf(left, now).tone] - RESULT_RANK[lastRunOf(right, now).tone] || byName(left, right));
  const ordered = orderAutomations(automations);
  const needsFix = (automation: T) => { const fix = fixOf(automation); return fix && !fix.fixed ? 0 : 1; };
  return ordered.map((automation, index) => ({ automation, index })).sort((left, right) => needsFix(left.automation) - needsFix(right.automation) || left.index - right.index).map(({ automation }) => automation);
}
