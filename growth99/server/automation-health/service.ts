// Growth99 customization: an automation whose run failed for a reason only the person can fix (a model that isn't
// available, a signed-out AI, no credit left) is paused with upstream's own pause, so it stops failing on every run,
// and the reason is kept for the app's "Paused — needs fix" line. A failure that usually passes leaves it on.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { classifyFailure, type FailureKind } from "../../shared/automation-failure.ts";

export type FixKind = Exclude<FailureKind, "retry">;

export interface ModelRef { instanceId: string; model: string }

/** One automation the server paused, and why. */
export interface AutoPause {
  routineId: string;
  runId: string;
  kind: FixKind;
  reason: string;
  /** The failure's own words, shortened; shown only behind "See full error". */
  error: string;
  at: number;
  /** The model it ran on when it failed: a model fix is done once it runs on another. */
  model?: ModelRef;
}

export interface HealthRun {
  id: string;
  routineId: string;
  status: string;
  error?: string;
  errorCode?: string;
}

export interface HealthRoutine {
  id: string;
  name?: string;
  enabled: boolean;
  botId: string;
  modelSelection?: ModelRef;
}

/** Upstream's RoutineManager, as far as this needs it: its list, and its pause. */
export interface HealthRoutines {
  listRoutines(): readonly HealthRoutine[];
  update(id: string, patch: { enabled: boolean }): unknown;
}

export interface AutomationHealthDeps {
  dataDir: string;
  routines(): HealthRoutines | null;
  botModel(botId: string): ModelRef | undefined;
  log(line: string): void;
  /** Runs the pause after upstream's failure handling returns, never inside it. */
  later?: (run: () => void) => void;
  now?: () => number;
}

export interface AutomationHealth {
  runFailed(run: HealthRun): void;
  /** What is still paused for a fix: a record whose automation is back on, or deleted, is dropped. */
  paused(): AutoPause[];
}

const ERROR_CHARS = 300;
const MAX_RECORDS = 500;

const stored = z.object({
  version: z.literal(1),
  paused: z.array(z.object({
    routineId: z.string(), runId: z.string(), kind: z.enum(["model", "sign-in", "credit"]), reason: z.string(), error: z.string(), at: z.number(),
    model: z.object({ instanceId: z.string(), model: z.string() }).optional(),
  })),
});

export const healthFile = (dataDir: string) => join(dataDir, "growth99", "automation-health.json");

export function readPaused(dataDir: string): AutoPause[] {
  try {
    const file = healthFile(dataDir);
    if (!existsSync(file)) return [];
    const parsed = stored.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data.paused : [];
  } catch {
    return [];
  }
}

function writePaused(dataDir: string, paused: readonly AutoPause[]): void {
  const file = healthFile(dataDir);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomic(file, `${JSON.stringify({ version: 1, paused }, null, 2)}\n`, { mode: 0o600 });
}

export function createAutomationHealth(deps: AutomationHealthDeps): AutomationHealth {
  const later = deps.later ?? ((run: () => void) => { setImmediate(run); });
  const now = deps.now ?? Date.now;
  let records = readPaused(deps.dataDir);

  const save = (next: AutoPause[]) => {
    records = next;
    try { writePaused(deps.dataDir, records); } catch (error) { deps.log(`growth99: automation health could not be saved: ${String(error)}`); }
  };

  const pause = (run: HealthRun, kind: FixKind, reason: string) => {
    const routines = deps.routines();
    const routine = routines?.listRoutines().find((candidate) => candidate.id === run.routineId);
    if (!routines || !routine?.enabled) return;
    try {
      routines.update(routine.id, { enabled: false });
    } catch (error) {
      deps.log(`growth99: could not pause automation ${routine.id}: ${String(error)}`);
      return;
    }
    const model = routine.modelSelection ?? deps.botModel(routine.botId);
    const record: AutoPause = {
      routineId: routine.id, runId: run.id, kind, reason, error: (run.error ?? "").slice(0, ERROR_CHARS), at: now(),
      ...(model ? { model: { instanceId: model.instanceId, model: model.model } } : {}),
    };
    save([...records.filter((kept) => kept.routineId !== routine.id), record].slice(-MAX_RECORDS));
    deps.log(`growth99: paused automation ${routine.id} until it is fixed (${kind})`);
  };

  return {
    runFailed(run) {
      if (run.status !== "failed") return;
      const failure = classifyFailure(run.error, run.errorCode);
      if (failure.kind === "retry") return;
      const kind = failure.kind;
      later(() => pause(run, kind, failure.reason));
    },
    paused() {
      const routines = deps.routines()?.listRoutines();
      if (!routines) return records;
      const off = new Set(routines.filter((routine) => !routine.enabled).map((routine) => routine.id));
      const kept = records.filter((record) => off.has(record.routineId));
      if (kept.length !== records.length) save(kept);
      return kept;
    },
  };
}
