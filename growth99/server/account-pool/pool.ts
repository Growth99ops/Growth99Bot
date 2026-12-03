// Growth99 customization: the account pool. An admin turns pooling on per provider (Settings → AI, on the provider's
// accounts card). With it on, every bot on one of that provider's accounts gets the provider's other accounts as backups
// after its own chosen ones, in a fixed order starting after the account it is on: it stays on one account until that
// account reaches its limit, then moves to the next one that can run. Upstream decides which may really take over
// (createLimitTakeover's weighBackups): it skips accounts that are not ready, limited, signed out or missing the bot's
// tools, moves the thread back once the first account's limit resets, and never rotates between sign-ins of the same
// Claude, ChatGPT or Grok subscription (limitBackupAllowed: that breaks those providers' terms). Antigravity accounts and
// pay-per-use keys may back each other up.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { AuditRow } from "../department-access/service.ts";

export const POOL_PATH = "/api/growth99/account-pool";

export interface PoolSettings {
  /** Pool every provider's accounts, unless `providers` says otherwise for one. */
  enabled: boolean;
  /** Also fall back to other providers' accounts (their default model), after every account of the bot's own provider. */
  otherProviders: boolean;
  /** Per provider (upstream's driver kind, e.g. "antigravityAgent"): pool its accounts or not. */
  providers?: Record<string, boolean>;
  /** Bots kept on the one account picked for them (chat's model menu → One account); every other bot on a pooled
   * provider uses the whole pool. */
  pinned?: Record<string, true>;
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
const stored = z.object({
  enabled: z.boolean(),
  otherProviders: z.boolean(),
  providers: z.record(z.string().max(64), z.boolean()).optional(),
  pinned: z.record(z.string().max(64), z.literal(true)).optional(),
}).strict();
const change = stored.omit({ pinned: true }).partial().extend({ pin: z.object({ botId: z.string().min(1).max(64), pinned: z.boolean() }).strict().optional() }).strict();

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

export function poolOn(settings: PoolSettings, driverKind: string): boolean {
  return settings.providers?.[driverKind] ?? settings.enabled;
}

export function currentPool(): PoolSettings {
  return current();
}

function current(): PoolSettings {
  if (cached) return cached;
  return dataDir ? (cached = readPool(dataDir)) : OFF;
}

const offers = (engine: PoolEngine, model: string) => engine.models.default === model || engine.models.options.some((option) => option.id === model);

/** The pool's backups for a thread on `from`, best first: the same provider's other accounts in a fixed order starting
 * after `from`'s, on the same model (or their default), then, if allowed, other providers' accounts on their default. */
export function poolBackups(from: Selection, engines: readonly PoolEngine[], settings: PoolSettings): Selection[] {
  const own = engines.find((engine) => engine.instanceId === from.instanceId);
  if (!own || !poolOn(settings, own.driverKind)) return [];
  const usable = engines.filter((engine) => engine.enabled && engine.instanceId !== from.instanceId && engine.models.default);
  const provider = engines.filter((engine) => engine.driverKind === own.driverKind);
  const after = provider.indexOf(own);
  const ring = [...provider.slice(after + 1), ...provider.slice(0, after)].filter((engine) => usable.includes(engine));
  const sameModel = (engine: PoolEngine): Selection => ({ instanceId: engine.instanceId, model: from.model, ...(from.effort ? { effort: from.effort } : {}), ...(from.variant ? { variant: from.variant } : {}) });
  const sameProvider = ring.map((engine): Selection => offers(engine, from.model) ? sameModel(engine) : { instanceId: engine.instanceId, model: engine.models.default });
  const others = settings.otherProviders
    ? usable.filter((engine) => engine.driverKind !== own.driverKind).map((engine): Selection => ({ instanceId: engine.instanceId, model: engine.models.default }))
    : [];
  return [...sameProvider, ...others];
}

/** The server's `chosen` backups with the pool's after them, for a thread on `from`. Hooked into createLimitTakeover in
 * server/index.ts. */
export function withAccountPool<T extends Selection>(chosen: T[], from: Selection | null | undefined, engines: readonly PoolEngine[], botId?: string): T[] {
  const settings = current();
  if (!from || (botId && settings.pinned?.[botId])) return chosen;
  const extra = poolBackups(from, engines, settings);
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
    const parsed = change.safeParse(body);
    if (!parsed.success) return json(res, 400, { error: "send { \"providers\": { \"<driver>\": true|false } }, \"enabled\", \"otherProviders\" or \"pin\": { \"botId\", \"pinned\" }" });
    const { providers, pin, ...rest } = parsed.data;
    const next: PoolSettings = { ...before, ...rest, ...(providers ? { providers: { ...before.providers, ...providers } } : {}) };
    if (pin) {
      const { [pin.botId]: _was, ...others } = before.pinned ?? {};
      next.pinned = pin.pinned ? { ...others, [pin.botId]: true } : others;
    }
    writePool(deps.dataDir, next);
    if (JSON.stringify(before) !== JSON.stringify(next)) {
      deps.record(ctx, { action: "account-pool.update", target: { kind: "account-pool" }, before: { ...before }, after: { ...next } });
    }
    return json(res, 200, next);
  };
}
