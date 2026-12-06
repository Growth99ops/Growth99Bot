// Growth99 customization: the Usage page's charts read through `UsageAccess`, so a department admin sees only their
// departments' bots. Upstream's /api/usage/insights stays admin-only: off a Team Cloud it does not narrow rows for members.
import { insightReadRange, summarizeInsights, validTimeZone } from "../../../server/usage-insights.ts";
import { flushUsageLedger, parseUsageRange, readUsage } from "../../../server/usage-ledger.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { USAGE_REFUSAL, type UsageAccess } from "./access.ts";
import { insightsMemo, ledgerStamp, readerKey } from "./insights-memo.ts";

export const INSIGHTS_PATH = "/api/growth99/usage/insights";

export function createScopedInsightsRoutes(deps: { dataDir: string; access: UsageAccess }): RouteHandler {
  return async ({ path, method, res, json, url, auth }) => {
    if (path !== INSIGHTS_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const filter = deps.access.filterFor(auth);
    if (!filter) return json(res, 403, { error: USAGE_REFUSAL });
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if (!parseUsageRange(from, to) || !from || !to) return json(res, 400, { error: "from and to must be YYYY-MM-DD, from no later than to, at most a year apart" });
    const timeZone = validTimeZone(url.searchParams.get("tz") ?? "UTC");
    if (!timeZone) return json(res, 400, { error: "tz must be an IANA time zone" });
    await flushUsageLedger(deps.dataDir);
    const range = insightReadRange(from, to);
    const stamp = ledgerStamp(deps.dataDir, range);
    const summary = insightsMemo.get(`scoped|${deps.dataDir}|${readerKey(auth)}|${deps.access.scopeKey(auth)}|${url.search}`, stamp,
      () => summarizeInsights(filter(readUsage(deps.dataDir, range)), { from, to }, timeZone));
    res.setHeader("cache-control", "no-store");
    return json(res, 200, summary);
  };
}
