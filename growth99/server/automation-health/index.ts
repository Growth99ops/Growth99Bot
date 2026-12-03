// Growth99 customization: the automation-health feature as installGrowth99 registers it.
import type { RouteHandler } from "../../../server/routes/pass.ts";
import type { NeedsYouItem } from "../../shared/needs-you.ts";
import { addNeedsYouSource } from "../needs-you/routes.ts";
import { createAutomationHealthRoutes } from "./routes.ts";
import { createAutomationHealth, type AutoPause, type AutomationHealthDeps, type HealthRoutine, type HealthRun } from "./service.ts";

export type { AutoPause, HealthRoutines } from "./service.ts";

let installed: ReturnType<typeof createAutomationHealth> | null = null;

/** Upstream's RoutineManager calls this for every run that ends failed (its `onRunFailed`). */
export function automationRunFailed(run: HealthRun): void {
  installed?.runFailed(run);
}

/** The automations paused until the person fixes them, for other Growth99 features (Needs you). */
export function automationsNeedingFix(): AutoPause[] {
  return installed?.paused() ?? [];
}

/** One Needs you item per automation paused until fixed, under the same id the failed-automation items use, so an
 * automation is listed once. */
export function pausedItems(paused: readonly AutoPause[], routines: readonly HealthRoutine[], visible: (botId: string) => boolean): NeedsYouItem[] {
  return paused.flatMap((record) => {
    const routine = routines.find((candidate) => candidate.id === record.routineId);
    if (!routine || !visible(routine.botId)) return [];
    return [{ id: `fix:${routine.id}`, kind: "fix" as const, automationId: routine.id, botId: routine.botId,
      title: `${routine.name?.trim() || "An automation"} is paused until it’s fixed`, detail: record.reason, at: record.at }];
  });
}

export function installAutomationHealth(deps: AutomationHealthDeps, routes: RouteHandler[]): void {
  const health = createAutomationHealth(deps);
  installed = health;
  routes.push(createAutomationHealthRoutes(health));
  addNeedsYouSource((visible) => pausedItems(health.paused(), deps.routines()?.listRoutines() ?? [], visible));
}
