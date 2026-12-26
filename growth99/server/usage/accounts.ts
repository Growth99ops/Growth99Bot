// Growth99 customization: usage per AI account (engine instance) for the Usage page's account tiles. Upstream's
// insights group by engine type only; every ledger row also keeps the account it ran on.
import { createTurnCounter, flushUsageLedger, readUsage, type TurnCount, type UsageRow } from "../../../server/usage-ledger.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { firstUsageDay } from "./all-time.ts";
import { USAGE_REFUSAL, type UsageAccess } from "./access.ts";
import { insightsMemo, ledgerStamp } from "./insights-memo.ts";

export const ACCOUNTS_USAGE_PATH = "/api/growth99/usage/accounts";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface AccountUsage {
  turns: number;
  tokens: number;
  costUsd: number;
  /** Turns whose cost is unknown (an unpriced model), so costUsd is a floor. */
  unpriced: number;
}

export function usageByAccount(rows: readonly UsageRow[]): Record<string, AccountUsage> {
  const out: Record<string, AccountUsage> = {};
  const unpriced: Record<string, TurnCount> = {};
  const counterOf = createTurnCounter();
  for (const row of rows) {
    const entry = out[row.instanceId] ??= { turns: 0, tokens: 0, costUsd: 0, unpriced: 0 };
    const countTurn = counterOf(row);
    countTurn(entry);
    entry.tokens += row.input + row.output + (row.cachedInput ?? 0);
    if (row.costUsd === null) { if (countTurn(unpriced[row.instanceId] ??= { turns: 0 })) entry.unpriced += 1; }
    else entry.costUsd += row.costUsd;
  }
  return out;
}

/** `from`/`to`: days, inclusive, read as UTC. Admins read every account's use; a department admin, their departments'. */
export function createAccountsUsageRoutes(deps: { dataDir: string; access: UsageAccess }): RouteHandler {
  return async ({ path, method, res, json, url, auth }) => {
    if (path !== ACCOUNTS_USAGE_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const filter = deps.access.filterFor(auth);
    if (!filter) return json(res, 403, { error: USAGE_REFUSAL });
    const from = url.searchParams.get("from") ?? "", to = url.searchParams.get("to") ?? "";
    if (!DAY.test(from) || !DAY.test(to) || from > to) return json(res, 400, { error: "send from and to as YYYY-MM-DD, from ≤ to" });
    await flushUsageLedger(deps.dataDir);
    const first = firstUsageDay(deps.dataDir);
    if (!first || to < first) return json(res, 200, { accounts: {} });
    const range = { from: new Date(`${from < first ? first : from}T00:00:00Z`), to: new Date(`${to}T23:59:59.999Z`) };
    const stamp = ledgerStamp(deps.dataDir, range);
    const accounts = await insightsMemo.get(`accounts|${deps.dataDir}|${deps.access.scopeKey(auth)}|${from}|${to}`, stamp, async () => usageByAccount(filter(await readUsage(deps.dataDir, range))));
    res.setHeader("cache-control", "no-store");
    return json(res, 200, { accounts });
  };
}
