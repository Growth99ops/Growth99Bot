// Growth99 customization: the four numbers at the top of a bot's profile (Version 6), read from upstream's usage
// ledger: turns this week and how many finished, the average turn against last week, work handed to it by other bots
// in 30 days and by whom most, and its spend in 30 days with its share of all spend. Whoever may read usage reads them
// (admins: every bot; department admins: their departments' bots); everyone else is refused and the profile leaves the
// numbers out.
import { firstInTurn, flushUsageLedger, readUsage, type UsageRow } from "../../../server/usage-ledger.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { USAGE_REFUSAL, type UsageAccess } from "../usage/access.ts";

const PATH = /^\/api\/growth99\/bots\/([\w-]{1,128})\/stats$/;
const DAY = 86_400_000;

export interface BotStats {
  runsThisWeek: number;
  /** Share of this week's turns that ended "ok", 0–100; null with no turns. */
  finishedPercent: number | null;
  averageTurnMs: number | null;
  /** The same average for the week before, for the trend; null when that week has no timed turns. */
  averageTurnLastWeekMs: number | null;
  handoffsIn: number;
  /** The bot that handed it work most often in 30 days. */
  topSenderId: string | null;
  spend30Usd: number;
  /** Its share of all spend in 30 days, 0–100; null when nothing was spent. */
  spendSharePercent: number | null;
}

function turnMs(row: UsageRow): number | null {
  if (!row.startedAt || !row.endedAt) return null;
  const ms = Date.parse(row.endedAt) - Date.parse(row.startedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

function average(values: readonly number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/** One row per turn: a turn that ran on more than one model has a row for each. */
function turnsOf(rows: readonly UsageRow[]): UsageRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => firstInTurn(seen, row));
}

/** `rows` cover at least the last 30 days before `now`, for every bot the reader may see. */
export function botStats(rows: readonly UsageRow[], botId: string, now: number): BotStats {
  const since = (days: number) => now - days * DAY;
  const at = (row: UsageRow) => Date.parse(row.at);
  const mine = rows.filter((row) => row.botId === botId);
  const turns = turnsOf(mine);
  const week = turns.filter((row) => at(row) >= since(7));
  const lastWeek = turns.filter((row) => at(row) >= since(14) && at(row) < since(7));
  const month = mine.filter((row) => at(row) >= since(30));
  const ended = week.filter((row) => row.outcome);
  const senders = new Map<string, number>();
  for (const row of turns) {
    if (at(row) < since(30)) continue;
    if (row.trigger.kind !== "bot" || !row.trigger.botId || row.trigger.botId === botId) continue;
    senders.set(row.trigger.botId, (senders.get(row.trigger.botId) ?? 0) + 1);
  }
  const top = [...senders].sort((a, b) => b[1] - a[1])[0];
  const spend = (list: readonly UsageRow[]) => list.reduce((sum, row) => sum + (row.costUsd ?? 0), 0);
  const all = spend(rows.filter((row) => at(row) >= since(30)));
  const own = spend(month);
  return {
    runsThisWeek: week.length,
    finishedPercent: ended.length ? Math.round((ended.filter((row) => row.outcome?.status === "ok").length / ended.length) * 100) : null,
    averageTurnMs: average(week.map(turnMs).filter((ms): ms is number => ms !== null)),
    averageTurnLastWeekMs: average(lastWeek.map(turnMs).filter((ms): ms is number => ms !== null)),
    handoffsIn: [...senders.values()].reduce((sum, count) => sum + count, 0),
    topSenderId: top?.[0] ?? null,
    spend30Usd: Math.round(own * 100) / 100,
    spendSharePercent: all > 0 ? Math.round((own / all) * 100) : null,
  };
}

export function createBotStatsRoutes(deps: { dataDir: string; access: UsageAccess }): RouteHandler {
  return async ({ path, method, res, json, auth }) => {
    const match = PATH.exec(path);
    if (!match) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const filter = deps.access.filterFor(auth);
    if (!filter) return json(res, 403, { error: USAGE_REFUSAL });
    await flushUsageLedger(deps.dataDir);
    const now = Date.now();
    const rows = filter(await readUsage(deps.dataDir, { from: new Date(now - 30 * DAY), to: new Date(now) }));
    res.setHeader("cache-control", "no-store");
    return json(res, 200, botStats(rows, match[1]!, now));
  };
}
