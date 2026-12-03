// Growth99 customization: what one row of the Version 1 Automations list says, in plain words: when it runs, when it
// runs next, how its last run went, and which list tab it belongs to.
import { appStatusParts, appWhen, skippedToday } from "@/lib/app-automations";
import { automationStatus, capital, clock, lastWhen, latestRun, nextWhen, plainWhen, runLine, type Automation, type AutomationStatus } from "@/lib/automations";
import { partlyDone } from "@/lib/routine-display";
import { isRoutineProblemRun, type RoutineRun } from "@/lib/routines";
import type { AutomationsKind } from "./automations-filter";

export type Tone = "success" | "danger" | "warning" | "accent" | "neutral";

export interface LastRun {
  tone: Tone;
  label: string;
  /** When it ran: "Today 9:02 AM". Empty before the first run. */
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

export function whenText(automation: Automation): string {
  const schedule = automation.schedule;
  if (automation.kind === "schedule" && schedule) {
    const plain = plainWhen(schedule);
    return schedule.type === "daily" ? plain.replace(timeOfDay(schedule.time, true), timeOfDay(schedule.time, false)) : plain;
  }
  if (automation.appTrigger) return appWhen(automation.appTrigger);
  return "When another app sends something";
}

export function nextRunText(automation: Automation, status: AutomationStatus, now = Date.now()): string {
  if (status.state === "done") return "Finished";
  if (status.state === "paused") return "Paused";
  if (automation.appTrigger) {
    const parts = [...appStatusParts(automation.appTrigger, Boolean(latestRun(automation))), skippedToday(automation.appTrigger, now) ?? ""].filter(Boolean);
    return parts.length ? capital(parts.join(" · ")) : "Each time it happens";
  }
  if (automation.kind === "webhook") return "Each time it’s called";
  if (automation.nextRunAt != null) return capital(nextWhen(automation.nextRunAt, now));
  if (automation.schedule?.type === "limit_reset") return "When the usage limit resets";
  return "Not scheduled";
}

export function lastRunOf(automation: Automation, now = Date.now()): LastRun {
  const latest = latestRun(automation);
  if (automation.checkedAt !== undefined && (!latest || automation.checkedAt >= (latest.finishedAt ?? runTime(latest)))) {
    return { tone: "neutral", label: "Nothing new", when: capital(lastWhen(automation.checkedAt, now)), text: "Checked and found nothing new" };
  }
  if (!latest) return { tone: "neutral", label: "Not run yet", when: "", text: "" };
  const line = runLine(latest, now);
  const run = (tone: Tone, label: string): LastRun => ({ tone, label, when: line.when, text: line.text });
  if (latest.status === "running" || latest.status === "queued") return run("accent", "Running");
  if (latest.status === "waiting") return line.mark === "!" ? run("warning", "Needs an answer") : run("neutral", "Waiting on team");
  if (latest.status === "cancelled") return run("neutral", "Stopped");
  if (partlyDone(latest)) return run("warning", "Partly done");
  if (latest.status === "completed") return run("success", "Succeeded");
  if (latest.status === "missed") return run("danger", "Missed");
  return run("danger", "Failed");
}

export const needsAttention = (automation: Automation): boolean =>
  automationStatus(automation).state === "needs-you" || automation.runs.some((run) => isRoutineProblemRun(run) && !run.seenAt);

export function kindPasses(automation: Automation, kind: AutomationsKind): boolean {
  if (kind === "scheduled") return automation.kind === "schedule";
  if (kind === "triggered") return automation.kind !== "schedule";
  if (kind === "attention") return needsAttention(automation);
  return true;
}
