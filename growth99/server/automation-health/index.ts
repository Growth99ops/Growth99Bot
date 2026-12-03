// Growth99 customization: the automation-health feature as installGrowth99 registers it.
import type { RouteHandler } from "../../../server/routes/pass.ts";
import { createAutomationHealthRoutes } from "./routes.ts";
import { createAutomationHealth, type AutoPause, type AutomationHealthDeps, type HealthRun } from "./service.ts";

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

export function installAutomationHealth(deps: AutomationHealthDeps, routes: RouteHandler[]): void {
  installed = createAutomationHealth(deps);
  routes.push(createAutomationHealthRoutes(installed));
}
