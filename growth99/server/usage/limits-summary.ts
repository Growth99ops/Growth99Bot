// Growth99 customization: what is left of each AI provider's limits across its accounts, for everyone signed in (the
// nav's "AI limits left" card). Built from the same reads as the admins' limits (upstream's plan usage, kept 45 seconds,
// and Antigravity's `agy usage`, kept 5 minutes per account), so a member's read starts no CLI of its own. The answer
// carries combined numbers per window and account counts only.
import type { InstanceConfigMap, ProviderSnapshot } from "../../../server/contracts.ts";
import type { PlanProviderRow, PlanUsageReport } from "../../../server/plan-usage.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { combineAccounts, windowsOf, type LimitsSummaryProvider, type LimitsSummaryReport } from "../../shared/limits-combined.ts";
import { antigravityAccounts, type AntigravityLimits } from "./limits.ts";

export const LIMITS_SUMMARY_PATH = "/api/growth99/usage/limits-summary";

const PLAN_DRIVERS = new Set(["antigravityAgent", "claudeAgent", "codex", "grokAgent", "opencodeGo"]);

/** Signed in and running, or reporting limits, as the Usage page counts a connected account. Pay-per-use keys and
 * custom endpoints have no plan limits and are left out. */
export function summarizeLimits(
  configs: InstanceConfigMap,
  snapshot: (id: string) => ProviderSnapshot | null | undefined,
  rows: readonly PlanProviderRow[],
  now = Date.now(),
): LimitsSummaryProvider[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const groups = new Map<string, Array<ReturnType<typeof windowsOf>>>();
  for (const [id, entry] of Object.entries(configs)) {
    if (!PLAN_DRIVERS.has(entry.driver) || entry.enabled === false || entry.hidden === true || entry.access === "api" || entry.access === "custom") continue;
    const row = byId.get(id);
    const state = snapshot(id);
    if (!row?.ok && !(state?.state === "available" && state.authenticated === true)) continue;
    const accounts = groups.get(entry.driver) ?? [];
    accounts.push(row?.ok ? windowsOf(row) : []);
    groups.set(entry.driver, accounts);
  }
  return [...groups].map(([driverKind, accounts]) => {
    const combined = combineAccounts(accounts, now);
    return { driverKind, accounts: combined.accounts, reporting: combined.reporting, atLimit: combined.atLimit, windows: combined.windows };
  });
}

export interface LimitsSummaryDeps {
  configs(): InstanceConfigMap;
  snapshot(id: string): ProviderSnapshot | null | undefined;
  limits: Pick<AntigravityLimits, "rows">;
  planUsage(configs: InstanceConfigMap): Promise<PlanUsageReport>;
  now?: () => number;
}

/** `GET /api/growth99/usage/limits-summary`: everyone signed in (listed in CLIENT_ALLOW). No refresh: members read what
 * the server already keeps. */
export function createLimitsSummaryRoutes(deps: LimitsSummaryDeps): RouteHandler {
  return async ({ path, method, res, json }) => {
    if (path !== LIMITS_SUMMARY_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const configs = deps.configs();
    const [plan, antigravity] = await Promise.all([
      deps.planUsage(configs).then((report) => report.providers, () => []),
      deps.limits.rows(antigravityAccounts(configs, deps.snapshot)).catch(() => []),
    ]);
    const now = (deps.now ?? Date.now)();
    const report: LimitsSummaryReport = { fetchedAt: new Date(now).toISOString(), providers: summarizeLimits(configs, deps.snapshot, [...plan, ...antigravity], now) };
    res.setHeader("cache-control", "no-store");
    return json(res, 200, report);
  };
}
