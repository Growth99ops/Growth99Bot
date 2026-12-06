// Growth99 customization: usage since the first recorded turn. Upstream's ledger keeps every month on disk
// (<data dir>/usage/YYYY-MM.jsonl) but its insights answer at most a year at a time.
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { summarizeInsights, validTimeZone } from "../../../server/usage-insights.ts";
import { flushUsageLedger, readUsage } from "../../../server/usage-ledger.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { USAGE_REFUSAL, type UsageAccess } from "./access.ts";
import { insightsMemo, ledgerStamp, readerKey } from "./insights-memo.ts";

export const ALL_TIME_PATH = "/api/growth99/usage/all-time";
const MONTH_FILE = /^(\d{4})-(\d{2})\.jsonl$/;
/** Every turn since the first moves All time by a hair: a new turn waits this long to show there. */
const ALL_TIME_FRESH_MS = 30_000;

/** The first day of the oldest month on disk, or null when nothing was recorded yet. */
export function firstUsageDay(dataDir: string): string | null {
  let files: string[];
  try {
    files = readdirSync(join(dataDir, "usage"));
  } catch {
    return null;
  }
  const months = files.map((name) => MONTH_FILE.exec(name)).filter((match) => match !== null).map((match) => `${match[1]}-${match[2]}`).sort();
  return months.length ? `${months[0]}-01` : null;
}

const today = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Admins read the whole server's usage; a department admin, their departments' (`access`). */
export function createAllTimeUsageRoutes(deps: { dataDir: string; access: UsageAccess }): RouteHandler {
  return async ({ path, method, res, json, url, auth }) => {
    if (path !== ALL_TIME_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const filter = deps.access.filterFor(auth);
    if (!filter) return json(res, 403, { error: USAGE_REFUSAL });
    const timeZone = validTimeZone(url.searchParams.get("tz") ?? "UTC");
    if (!timeZone) return json(res, 400, { error: "tz must be an IANA time zone" });
    await flushUsageLedger(deps.dataDir);
    const to = today(timeZone);
    const from = firstUsageDay(deps.dataDir) ?? to;
    const stamp = ledgerStamp(deps.dataDir, "all");
    const summary = insightsMemo.get(`all-time|${deps.dataDir}|${readerKey(auth)}|${deps.access.scopeKey(auth)}|${timeZone}|${to}`, stamp, () => {
      const rows = filter(readUsage(deps.dataDir, { from: new Date(`${from}T00:00:00Z`), to: new Date() }));
      return summarizeInsights(rows, { from: from > to ? to : from, to }, timeZone);
    }, ALL_TIME_FRESH_MS);
    res.setHeader("cache-control", "no-store");
    return json(res, 200, summary);
  };
}
