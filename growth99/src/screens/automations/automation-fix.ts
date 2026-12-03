// Growth99 customization: the one fix an automation needs, as a label and an action. An automation that failed for a
// reason only the person can fix (the server pauses it) offers exactly one button: "Pick a working model", "Sign in
// again" or "Add credit"; once that is done, "Resume". A failure that usually passes offers none: it tries again by
// itself. Never "Run now".
import { useSyncExternalStore } from "react";

import type { Automation } from "@/lib/automations";
import { isCountedSkip, type RoutineRun } from "@/lib/routines";
import { useStoreSelector, sameFields } from "@/state/store-select";
import { classifyFailure, FIX_LABEL, namedModel, type FailureKind } from "../../../shared/automation-failure";
import { useAutomationHealth, type AutoPause } from "./automation-health";

export type FixKind = Exclude<FailureKind, "retry">;
export type FixAction = "pick-model" | "sign-in" | "add-credit" | "resume";

export interface AutomationFix {
  label: string;
  action: FixAction;
  kind: FixKind;
  /** One plain sentence: "The model it uses isn’t available". */
  reason: string;
  /** The failure's own words, for "See full error". */
  error: string;
  /** Switched off until fixed (by the server, or by the person). */
  paused: boolean;
  /** The fix looks done: Resume is the one button left. */
  fixed: boolean;
}

export interface ModelRef { instanceId: string; model: string }

export interface FixContext {
  /** The server's record of why it paused this automation. */
  record?: AutoPause;
  /** The model it runs on now: its own, else its bot's. */
  model?: ModelRef;
  /** Whether the engine of that model is signed in now; undefined when not known. */
  signedIn?: boolean;
  /** The person already opened this fix (sign in, add credit). */
  fixOpened?: boolean;
}

const ACTION: Record<FixKind, FixAction> = { model: "pick-model", "sign-in": "sign-in", credit: "add-credit" };

const settledRuns = (runs: readonly RoutineRun[]) => runs.filter((run) => run.status !== "cancelled" && run.status !== "queued" && !isCountedSkip(run));

/** The failure that needs the person: the server's record, else the automation's newest finished run when only the
 * person can fix it. */
function failureOf(automation: Pick<Automation, "runs">, record: AutoPause | undefined): { kind: FixKind; reason: string; error: string; model?: ModelRef } | null {
  if (record) return { kind: record.kind, reason: record.reason, error: record.error, ...(record.model ? { model: record.model } : {}) };
  const latest = settledRuns(automation.runs)[0];
  if (latest?.status !== "failed") return null;
  const failure = classifyFailure(latest.error, latest.errorCode);
  return failure.kind === "retry" ? null : { kind: failure.kind, reason: failure.reason, error: latest.error ?? "" };
}

function looksFixed(kind: FixKind, failure: { error: string; model?: ModelRef }, context: FixContext): boolean {
  if (kind === "model") {
    if (!context.model) return false;
    if (failure.model) return failure.model.instanceId !== context.model.instanceId || failure.model.model !== context.model.model;
    const named = namedModel(failure.error);
    return named !== null && named !== context.model.model;
  }
  if (kind === "sign-in") return context.fixOpened === true && context.signedIn !== false;
  return context.fixOpened === true;
}

/** The one fix this automation needs now, or null when it needs none. */
export function automationFix(automation: Pick<Automation, "kind" | "enabled" | "runs">, context: FixContext = {}): AutomationFix | null {
  if (automation.kind !== "schedule") return null;
  const failure = failureOf(automation, context.record);
  if (!failure) return null;
  const paused = !automation.enabled;
  const fixed = looksFixed(failure.kind, failure, context);
  if (!paused && fixed) return null;
  const resume = paused && fixed;
  return {
    label: resume ? "Resume" : FIX_LABEL[failure.kind],
    action: resume ? "resume" : ACTION[failure.kind],
    kind: failure.kind, reason: failure.reason, error: failure.error, paused, fixed,
  };
}

/** "Paused — needs fix", "Paused — ready to resume", "Needs fix". */
export const fixStateLabel = (fix: AutomationFix): string => !fix.paused ? "Needs fix" : fix.fixed ? "Paused — ready to resume" : "Paused — needs fix";

const opened = new Set<string>();
let openedVersion = 0;
const openedListeners = new Set<() => void>();

/** The person opened Sign in or Add credit for this automation: from now on its button offers Resume. */
export function markFixOpened(automationId: string): void {
  opened.add(automationId);
  openedVersion += 1;
  for (const listener of openedListeners) listener();
}

export function forgetFixOpened(automationId: string): void {
  if (!opened.delete(automationId)) return;
  openedVersion += 1;
  for (const listener of openedListeners) listener();
}

const useOpenedVersion = () => useSyncExternalStore((listener) => { openedListeners.add(listener); return () => openedListeners.delete(listener); }, () => openedVersion, () => openedVersion);

/** automationFix with everything the app knows: the server's record, the model it runs on and its engine's sign-in. */
export function useFixOf(): (automation: Pick<Automation, "id" | "kind" | "enabled" | "runs" | "botId">) => AutomationFix | null {
  const health = useAutomationHealth();
  useOpenedVersion();
  const { routines, botModels, instances } = useStoreSelector((s) => ({
    routines: s.routines, instances: s.instances,
    botModels: s.bots.map((bot) => [bot.id, bot.modelSelection?.instanceId ?? "", bot.modelSelection?.model ?? ""].join("\u0001")).join("\u0002"),
  }), sameFields);
  const botModel = (botId: string): ModelRef | undefined => {
    for (const entry of botModels.split("\u0002")) {
      const [id, instanceId, model] = entry.split("\u0001");
      if (id === botId && instanceId && model) return { instanceId, model };
    }
    return undefined;
  };
  return (automation) => {
    const selection = routines.find((routine) => routine.id === automation.id)?.modelSelection ?? botModel(automation.botId);
    const instance = selection && instances.find((candidate) => candidate.instanceId === selection.instanceId);
    return automationFix(automation, {
      record: health.paused.get(automation.id),
      ...(selection ? { model: { instanceId: selection.instanceId, model: selection.model } } : {}),
      ...(instance ? { signedIn: instance.snapshot.state === "available" && instance.snapshot.authenticated === true } : {}),
      fixOpened: opened.has(automation.id),
    });
  };
}

export function useAutomationFix(automation: Pick<Automation, "id" | "kind" | "enabled" | "runs" | "botId">): AutomationFix | null {
  return useFixOf()(automation);
}

/** Changed (a new model, its time, switched back on) since its last failure: the failures before do not need the person;
 * it tries again at its next time. */
export function useChangedSinceFailure(): (automation: Pick<Automation, "id" | "enabled" | "runs">) => boolean {
  const routines = useStoreSelector((s) => s.routines);
  return (automation) => {
    const routine = routines.find((candidate) => candidate.id === automation.id);
    const latest = settledRuns(automation.runs)[0];
    if (!routine?.enabled || !latest || (latest.status !== "failed" && latest.status !== "missed")) return false;
    return routine.updatedAt > (latest.finishedAt ?? latest.createdAt);
  };
}
