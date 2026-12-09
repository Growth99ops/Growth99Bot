// Growth99 customization: what is left of each Antigravity account's limits, for the Usage page. Upstream's
// `/api/plan-usage` covers Claude, Codex and OpenCode; Antigravity's rows come from Google's own `agy usage` here, in
// upstream's row shape, through a separate admin-only read so a slow CLI never holds the other providers' rows.
import type { InstanceConfigMap, ProviderSnapshot } from "../../../server/contracts.ts";
import type { PlanProviderRow, PlanWindows } from "../../../server/plan-usage.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { isAdmin } from "../department-admins/scope.ts";
import { parseAgyUsage } from "./agy-usage.ts";
import type { AgyAccount, AgyRun } from "./agy-runner.ts";

export const LIMITS_PATH = "/api/growth99/usage/limits";

const CACHE_MS = 5 * 60_000;
const TIMEOUT_MS = 15_000;
/** A runner that ignores its own timeout still never holds the answer longer than this past it. */
const GUARD_MS = 2_000;
const PARALLEL = 2;

export const LIMIT_ERRORS = {
  signedOut: "Signed out of Antigravity. Sign in again in Settings → AI → Antigravity to see its limits.",
  classic: "Antigravity's limits show with Google's Antigravity CLI. Switch this account to it in Settings → AI.",
  timeout: "Antigravity took too long to report its limits. Try Refresh.",
  unreadable: "Couldn't read Antigravity's limits. Try Refresh.",
  busy: "The server is short of memory, so Antigravity's limits are read once its bots have room. Try Refresh in a few minutes.",
} as const;

export interface LimitsRow extends PlanProviderRow {
  /** The Google account Antigravity reported, when it names one. */
  email?: string;
}

export interface LimitsAccount extends AgyAccount {
  /** The account's last snapshot says signed out: no CLI is started for it. */
  signedOut: boolean;
}

/** Every enabled Antigravity account, added ones too. `usageMeter: false` keeps an account unread, as upstream's own
 * quota polling did. */
export function antigravityAccounts(configs: InstanceConfigMap, snapshot: (id: string) => ProviderSnapshot | null | undefined): LimitsAccount[] {
  return Object.entries(configs).flatMap(([id, entry]) => {
    if (entry.driver !== "antigravityAgent" || entry.enabled === false) return [];
    const config = entry.config && typeof entry.config === "object" ? entry.config as Record<string, unknown> : {};
    if (config.usageMeter === false) return [];
    const email = snapshot(id)?.account?.email?.trim();
    return [{
      id,
      name: email ? `Antigravity · ${email}` : entry.displayName?.trim() || "Antigravity",
      ...(typeof config.cli === "string" && config.cli.trim() ? { cli: config.cli } : {}),
      environment: { ...entry.environment },
      signedOut: snapshot(id)?.authenticated === false,
    }];
  });
}

const closedWindows = (): PlanWindows => ({
  plan: null,
  fiveHour: { available: false, remainingPercent: null, usedPercent: null, resetsAt: null },
  weekly: { available: false, remainingPercent: null, usedPercent: null, resetsAt: null },
  extra: [],
  models: [],
});

function errorRow(account: LimitsAccount, error: string): LimitsRow {
  return { id: account.id, name: account.name, driver: "antigravity", ok: false, error, ...closedWindows() };
}

function cacheKey(account: LimitsAccount): string {
  return JSON.stringify([account.id, account.cli ?? "", Object.entries(account.environment).sort(([a], [b]) => a.localeCompare(b))]);
}

export interface AntigravityLimitsOptions {
  run: AgyRun;
  now?: () => number;
  cacheMs?: number;
  timeoutMs?: number;
  /** The server is short of memory or turns wait for room: no CLI is started, the last answer stands. */
  busy?: () => boolean;
}

export class AntigravityLimits {
  readonly #run: AgyRun;
  readonly #now: () => number;
  readonly #cacheMs: number;
  readonly #timeoutMs: number;
  readonly #busy: () => boolean;
  readonly #cache = new Map<string, { key: string; at: number; row: LimitsRow }>();
  readonly #reading = new Map<string, Promise<LimitsRow>>();

  constructor(options: AntigravityLimitsOptions) {
    this.#run = options.run;
    this.#now = options.now ?? Date.now;
    this.#cacheMs = options.cacheMs ?? CACHE_MS;
    this.#timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
    this.#busy = options.busy ?? (() => false);
  }

  async rows(accounts: readonly LimitsAccount[], refresh = false): Promise<LimitsRow[]> {
    const ids = new Set(accounts.map((account) => account.id));
    for (const id of this.#cache.keys()) if (!ids.has(id)) this.#cache.delete(id);
    const rows: LimitsRow[] = [];
    let next = 0;
    const worker = async () => {
      for (let at = next++; at < accounts.length; at = next++) rows[at] = await this.#row(accounts[at]!, refresh);
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, accounts.length) }, worker));
    return rows;
  }

  #row(account: LimitsAccount, refresh: boolean): Promise<LimitsRow> {
    if (account.signedOut) return Promise.resolve(errorRow(account, LIMIT_ERRORS.signedOut));
    const key = cacheKey(account);
    const cached = this.#cache.get(account.id);
    if (!refresh && cached?.key === key && this.#now() - cached.at < this.#cacheMs) return Promise.resolve({ ...cached.row, name: account.name });
    const running = this.#reading.get(key);
    if (running) return running;
    if (this.#busy()) return Promise.resolve(cached?.key === key ? { ...cached.row, name: account.name } : errorRow(account, LIMIT_ERRORS.busy));
    const read = this.#read(account).then((row) => {
      this.#cache.set(account.id, { key, at: this.#now(), row });
      return row;
    }).finally(() => this.#reading.delete(key));
    this.#reading.set(key, read);
    return read;
  }

  async #read(account: LimitsAccount): Promise<LimitsRow> {
    let guard: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<{ kind: "timeout" }>((resolve) => { guard = setTimeout(() => resolve({ kind: "timeout" }), this.#timeoutMs + GUARD_MS); });
    try {
      const result = await Promise.race([this.#run(account, this.#timeoutMs), late]);
      if (result.kind === "classic") return errorRow(account, LIMIT_ERRORS.classic);
      if (result.kind === "timeout") return errorRow(account, LIMIT_ERRORS.timeout);
      if (result.kind === "failed") return errorRow(account, LIMIT_ERRORS.unreadable);
      const usage = parseAgyUsage(result.output);
      if (!usage.ok) return errorRow(account, usage.reason === "signed-out" ? LIMIT_ERRORS.signedOut : LIMIT_ERRORS.unreadable);
      return {
        id: account.id,
        name: usage.email && !account.name.includes("@") ? `Antigravity · ${usage.email}` : account.name,
        driver: "antigravity",
        ok: true,
        error: null,
        ...usage.windows,
        ...(usage.email ? { email: usage.email } : {}),
      };
    } catch {
      return errorRow(account, LIMIT_ERRORS.unreadable);
    } finally {
      clearTimeout(guard);
    }
  }
}

export interface LimitsRouteDeps {
  configs(): InstanceConfigMap;
  snapshot(id: string): ProviderSnapshot | null | undefined;
  limits: Pick<AntigravityLimits, "rows">;
  now?: () => number;
}

/** `GET /api/growth99/usage/limits[?refresh=1]`: admins only, like upstream's `/api/plan-usage`. */
export function createLimitsRoutes(deps: LimitsRouteDeps): RouteHandler {
  return async ({ path, method, res, json, url, auth }) => {
    if (path !== LIMITS_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    if (!isAdmin(auth)) return json(res, 403, { error: "Only admins see each account's limits." });
    const providers = await deps.limits.rows(antigravityAccounts(deps.configs(), deps.snapshot), url.searchParams.get("refresh") === "1");
    res.setHeader("cache-control", "no-store");
    return json(res, 200, { fetchedAt: new Date((deps.now ?? Date.now)()).toISOString(), providers });
  };
}
