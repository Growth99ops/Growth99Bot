// Growth99 customization: the Usage page's charts read through `UsageAccess`, so a department admin sees only their
// departments' bots. Upstream's /api/usage/insights stays admin-only: off a Team Cloud it does not narrow rows for members.
import { createInsights, insightReadRange, summarizeInsights, validTimeZone } from "../../../server/usage-insights.ts";
import { flushUsageLedger, parseUsageRange, readUsage, usageRows, type UsageRow } from "../../../server/usage-ledger.ts";
import type { UsageInsights } from "../../../shared/usage-insights.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { USAGE_REFUSAL, type RowFilter, type UsageAccess } from "./access.ts";
import { insightsMemo, ledgerStamp } from "./insights-memo.ts";

export const INSIGHTS_PATH = "/api/growth99/usage/insights";
const MAX_SERIES = 50;

export interface BotSeriesPoint { start: string; costUsd: number; tokens: number }

/** Each bot's spend and tokens per bucket of the range (`?bots=a,b`): the Usage page's trend lines. */
export function botSeries(rows: readonly UsageRow[], ids: readonly string[], range: { from: string; to: string }, timeZone: string): Record<string, BotSeriesPoint[]> {
  const byBot = new Map<string, UsageRow[]>(ids.map((id) => [id, []]));
  for (const row of rows) byBot.get(row.botId)?.push(row);
  return Object.fromEntries([...byBot].map(([id, own]) => [id, summarizeInsights(own, range, timeZone).buckets.map((bucket) => ({
    start: bucket.start,
    costUsd: bucket.costUsd,
    tokens: bucket.input + bucket.cachedInput + bucket.output,
  }))]));
}

/** One period's charts from the rows `filter` keeps, added up a batch at a time so the server gets on with other work. */
export async function scopedInsights(dataDir: string, read: { from: Date; to: Date }, filter: RowFilter, period: { from: string; to: string }, timeZone: string): Promise<UsageInsights> {
  const insights = createInsights(period, timeZone);
  for await (const rows of usageRows(dataDir, read)) for (const row of filter(rows)) insights.add(row);
  return insights.result();
}

export function seriesIds(value: string | null): string[] | null {
  if (value === null) return null;
  return [...new Set(value.split(",").map((id) => id.trim()).filter(Boolean))].slice(0, MAX_SERIES);
}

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
    const ids = seriesIds(url.searchParams.get("bots"));
    if (ids) {
      const bots = await insightsMemo.get(`series|${deps.dataDir}|${deps.access.scopeKey(auth)}|${url.search}`, stamp,
        async () => botSeries(filter(await readUsage(deps.dataDir, range)), ids, { from, to }, timeZone));
      res.setHeader("cache-control", "no-store");
      return json(res, 200, { bots });
    }
    const summary = await insightsMemo.get(`scoped|${deps.dataDir}|${deps.access.scopeKey(auth)}|${url.search}`, stamp,
      () => scopedInsights(deps.dataDir, range, filter, { from, to }, timeZone));
    res.setHeader("cache-control", "no-store");
    return json(res, 200, summary);
  };
}
