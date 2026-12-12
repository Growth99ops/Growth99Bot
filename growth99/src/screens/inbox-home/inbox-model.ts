// Growth99 customization: the Inbox's "Last 24 runs" strip, worked out from an automation's runs (pure, so it is tested).
import type { RoutineRun } from "@/lib/routines";

const SHOWN = 24;

export interface RunStrip {
  /** Oldest first. */
  runs: Array<{ id: string; ok: boolean }>;
  /** When the runs started failing, when the newest runs all failed after an earlier one finished. */
  stoppedAt: number | null;
  label: string;
}

const settled = (run: RoutineRun) => run.status === "completed" || run.status === "failed" || run.status === "missed";

/** `runs` newest first, as upstream keeps them. */
export function runStrip(runs: readonly RoutineRun[]): RunStrip {
  const recent = runs.filter(settled).slice(0, SHOWN).reverse();
  const shown = recent.map((run) => ({ id: run.id, ok: run.status === "completed" }));
  const lastOk = shown.map((run) => run.ok).lastIndexOf(true);
  const failing = shown.length - 1 - lastOk;
  const firstFail = lastOk >= 0 && failing > 0 ? recent[lastOk + 1] : undefined;
  const stoppedAt = firstFail ? firstFail.startedAt ?? firstFail.scheduledFor : null;
  const finished = shown.filter((run) => run.ok).length;
  const label = !shown.length ? "No runs yet"
    : failing === 0 ? `All of the last ${shown.length} runs finished`
    : lastOk < 0 ? `None of the last ${shown.length} runs finished`
    : `${finished} of the last ${shown.length} runs finished; the last ${failing} did not`;
  return { runs: shown, stoppedAt, label };
}

export function visibleSelection<T>(items: readonly T[], selected: string | null, key: (item: T) => string): T | null {
  return items.find((item) => key(item) === selected) ?? items[0] ?? null;
}
