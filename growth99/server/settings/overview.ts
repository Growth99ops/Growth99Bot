// Growth99 customization: what Settings → Overview's hero says about the server that upstream does not send: when this
// server process started, for "Up for 14 days". Admin-only (it is not in CLIENT_ALLOW).
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";

export const SETTINGS_OVERVIEW_PATH = "/api/growth99/settings/overview";

export interface SettingsOverview {
  startedAt: number;
}

export function createSettingsOverviewRoutes(deps: { now?: () => number; uptimeS?: () => number } = {}): RouteHandler {
  const now = deps.now ?? Date.now;
  const uptime = deps.uptimeS ?? process.uptime;
  return async (ctx) => {
    const { path, method, res, json } = ctx;
    if (path !== SETTINGS_OVERVIEW_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const overview: SettingsOverview = { startedAt: Math.round(now() - uptime() * 1000) };
    return json(res, 200, overview);
  };
}
