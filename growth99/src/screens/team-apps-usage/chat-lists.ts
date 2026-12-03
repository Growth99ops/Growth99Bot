// Growth99 customization: the lists behind the chat header's Conversations and Runs tabs (UX brief §6.3).
import type { Task } from "@/state/store";
import type { RoutineRun, RoutineRunStatus } from "@/lib/routines";

export interface ConversationRow {
  threadId: string;
  title: string;
  at: number;
  archived: boolean;
  unread: boolean;
  busy: boolean;
  waiting: boolean;
}

export const plainTitle = (title: string | undefined, fallback = "New chat") => (/^\s*new thread\s*$/i.test(title ?? "") ? "" : title)
  ?.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|__|[*`~]|^\s*(?:#+|>)\s*/g, "").replace(/\s+/g, " ").trim() || fallback;

/** One bot's conversations, newest first: automation runs are left to the Runs tab, archived ones only when asked. */
export function conversationRows(tasks: readonly Task[] | undefined, query: string, showArchived: boolean): ConversationRow[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (tasks ?? [])
    .filter((task) => !task.routineRunId)
    .filter((task) => showArchived ? task.archivedAt !== undefined : task.archivedAt === undefined)
    .map((task) => ({
      threadId: task.threadId,
      title: plainTitle(task.title),
      at: task.updatedAt ?? task.createdAt,
      archived: task.archivedAt !== undefined,
      unread: Boolean(task.unread),
      busy: Boolean(task.busy),
      waiting: task.activity === "waiting-on-you",
    }))
    .filter((row) => words.every((word) => row.title.toLowerCase().includes(word)))
    .sort((a, b) => b.at - a.at);
}

export type RunResult = "done" | "failed" | "working" | "waiting" | "stopped" | "missed" | "queued";

const RESULT: Record<RoutineRunStatus, RunResult> = {
  queued: "queued", running: "working", waiting: "waiting", completed: "done", failed: "failed", cancelled: "stopped", missed: "missed",
};

export const RUN_RESULT_LABEL: Record<RunResult, string> = {
  done: "Done", failed: "Failed", working: "Working", waiting: "Waiting for you", stopped: "Stopped", missed: "Missed", queued: "Starting soon",
};

export interface RunRow {
  id: string;
  name: string;
  result: RunResult;
  at: number;
  threadId?: string;
  routineId: string;
  reason?: string;
}

/** One bot's automation runs, newest first. */
export function runRows(runs: readonly RoutineRun[], botId: string): RunRow[] {
  return runs
    .filter((run) => run.botId === botId && !(run.status === "missed" && run.skipped !== undefined && run.skipped.told !== true))
    .map((run) => ({
      id: run.id,
      name: plainTitle(run.routineName, "Automation"),
      result: RESULT[run.status] ?? "done",
      at: run.startedAt ?? run.scheduledFor,
      threadId: run.resultsThreadId ?? run.threadId ?? run.sourceThreadId,
      routineId: run.routineId,
      reason: run.status === "failed" ? (run.error?.split("\n")[0]?.trim() || "It stopped with an error") : undefined,
    }))
    .sort((a, b) => b.at - a.at);
}
