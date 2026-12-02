// Growth99 customization: the account pool. When a bot's AI account reaches its usage limit, every other connected
// account becomes a backup after the bot's own chosen ones, so the bot keeps working. Upstream decides which of them may
// really take over (createLimitTakeover's weighBackups): it skips accounts that are not ready, limited, signed out or
// missing the bot's tools, and never rotates between sign-ins of the same Claude, ChatGPT or Grok subscription
// (limitBackupAllowed: that breaks those providers' terms). Antigravity accounts and pay-per-use keys may back each other up.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { AuditRow } from "../department-access/service.ts";

export const POOL_PATH = "/api/growth99/account-pool";

export interface PoolSettings {
  enabled: boolean;
  /** Also fall back to other providers' accounts (their default model), after every account of the bot's own provider. */
  otherProviders: boolean;
}

export interface Selection { instanceId: string; model: string; effort?: string; variant?: string }

/** What the pool reads of each engine: upstream's registry instances. */
export interface PoolEngine {
  instanceId: string;
  driverKind: string;
  enabled: boolean;
  models: { default: string; options: ReadonlyArray<{ id: string }> };
}

const OFF: PoolSettings = { enabled: false, otherProviders: false };
const stored = z.object({ enabled: z.boolean(), otherProviders: z.boolean() }).strict();

let dataDir: string | null = null;
let cached: PoolSettings | null = null;

export function poolFile(dir: string): string {
  return join(dir, "growth99", "account-pool.json");
}

export function readPool(dir: string): PoolSettings {
  try {
    const file = poolFile(dir);
    if (!existsSync(file)) return OFF;
    const parsed = stored.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : OFF;
  } catch {
    return OFF;
  }
}

function writePool(dir: string, settings: PoolSettings): void {
  const file = poolFile(dir);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomic(file, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600 });
  cached = settings;
}

export function startAccountPool(dir: string): void {
  dataDir = dir;
  cached = readPool(dir);
}

function current(): PoolSettings {
  if (cached) return cached;
  return dataDir ? (cached = readPool(dataDir)) : OFF;
}

const offers = (engine: PoolEngine, model: string) => engine.models.default === model || engine.models.options.some((option) => option.id === model);

/** The pool's backups for a bot on `from`, best first: the same provider's other accounts on the same model (or their
 * default), then, if allowed, other providers' accounts on their default model. */
export function poolBackups(from: Selection, engines: readonly PoolEngine[], settings: PoolSettings): Selection[] {
  if (!settings.enabled) return [];
  const own = engines.find((engine) => engine.instanceId === from.instanceId);
  if (!own) return [];
  const usable = engines.filter((engine) => engine.enabled && engine.instanceId !== from.instanceId && engine.models.default);
  const sameProvider = usable.filter((engine) => engine.driverKind === own.driverKind)
    .map((engine): Selection => offers(engine, from.model) ? { instanceId: engine.instanceId, model: from.model, ...(from.effort ? { effort: from.effort } : {}) } : { instanceId: engine.instanceId, model: engine.models.default });
  const others = settings.otherProviders
    ? usable.filter((engine) => engine.driverKind !== own.driverKind).map((engine): Selection => ({ instanceId: engine.instanceId, model: engine.models.default }))
    : [];
  return [...sameProvider, ...others];
}

/** The server's `chosen` backups with the pool's after them. Hooked into createLimitTakeover in server/index.ts. */
export function withAccountPool<T extends Selection>(chosen: T[], bot: { modelSelection: Selection } | null | undefined, engines: readonly PoolEngine[]): T[] {
  if (!bot) return chosen;
  const extra = poolBackups(bot.modelSelection, engines, current());
  const seen = new Set(chosen.map((pick) => `${pick.instanceId}\0${pick.model}`));
  return [...chosen, ...extra.filter((pick) => !seen.has(`${pick.instanceId}\0${pick.model}`)) as T[]];
}

export interface PoolRouteDeps {
  dataDir: string;
  record(ctx: RouteContext, row: AuditRow): void;
}

/** Admin-only (not in CLIENT_ALLOW). */
export function createAccountPoolRoutes(deps: PoolRouteDeps): RouteHandler {
  return async (ctx) => {
    const { path, method, res, json } = ctx;
    if (path !== POOL_PATH) return PASS;
    if (method === "GET") return json(res, 200, readPool(deps.dataDir));
    if (method !== "PUT") return json(res, 405, { error: "use GET or PUT" });
    let body: unknown;
    try {
      body = await ctx.readBody(ctx.req, 4_000);
    } catch {
      return json(res, 400, { error: "send a JSON object" });
    }
    const before = readPool(deps.dataDir);
    const parsed = stored.partial().strict().safeParse(body);
    if (!parsed.success) return json(res, 400, { error: "send { \"enabled\": true|false, \"otherProviders\": true|false }" });
    const next: PoolSettings = { ...before, ...parsed.data };
    writePool(deps.dataDir, next);
    if (before.enabled !== next.enabled || before.otherProviders !== next.otherProviders) {
      deps.record(ctx, { action: "account-pool.update", target: { kind: "account-pool" }, before: { ...before }, after: { ...next } });
    }
    return json(res, 200, next);
  };
}
