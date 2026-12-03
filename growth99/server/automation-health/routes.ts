// Growth99 customization: GET /api/growth99/automation-health, what the Automations page needs beyond upstream's
// routines: the automations paused until fixed, and the zone the server's schedules tell time in.
import { currentTimeZone } from "../../../server/time-zone.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import type { AutomationHealth } from "./service.ts";

export const AUTOMATION_HEALTH_PATH = "/api/growth99/automation-health";

export function createAutomationHealthRoutes(health: AutomationHealth, zone: () => string = currentTimeZone): RouteHandler {
  return async ({ path, method, res, json }) => {
    if (path !== AUTOMATION_HEALTH_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    return json(res, 200, { timeZone: zone(), paused: health.paused() });
  };
}
