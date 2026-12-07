// Growth99 customization: what is LEFT of a provider's limits across all its accounts. Each window (5-hour, Weekly,
// Antigravity's "Gemini · Weekly") is averaged over the accounts that report it, so a pool of 4 accounts at 100, 100,
// 100 and 0 has 75% left; the window with the least left is the provider's headline. Shared by the server's members'
// summary and every place the app shows a provider's limits.

/** One limit window; `section` is the model group it belongs to (Antigravity's "Gemini"), null for the account's own. */
export interface LimitWindow { section: string | null; label: string; left: number; resetsAt: string | null }

/** A window across a provider's accounts. `accounts` reported it; `atLimit` of them have 5% or less of it left. */
export interface CombinedWindow extends LimitWindow { accounts: number; atLimit: number }

export interface CombinedLimits {
  /** In the order the accounts list them. */
  windows: CombinedWindow[];
  /** The window with the least left; undefined when no account shares its limits. */
  low: CombinedWindow | undefined;
  accounts: number;
  /** Accounts that share at least one window. */
  reporting: number;
  /** Accounts whose tightest window has 5% or less left. */
  atLimit: number;
}

/** 5% or less left is "at its limit" everywhere the app says so. */
export const AT_LIMIT_LEFT = 5;

interface RowWindow { available: boolean; remainingPercent: number | null; usedPercent: number | null; resetsAt: string | null }
interface RowExtra { label: string; remainingPercent: number; usedPercent: number; resetsAt: string | null }

/** The parts of upstream's plan-usage row (and Growth99's Antigravity row) that carry limits. */
export interface LimitRow {
  fiveHour: RowWindow;
  weekly: RowWindow;
  extra: readonly RowExtra[];
  models?: ReadonlyArray<{ name: string; windows: readonly RowExtra[] }>;
}

const leftOf = (remaining: number | null, used: number | null): number | null => {
  const value = remaining ?? (used === null ? null : 100 - used);
  return value === null || !Number.isFinite(value) ? null : Math.round(Math.min(100, Math.max(0, value)));
};

export function windowsOf(row: LimitRow): LimitWindow[] {
  const windows: LimitWindow[] = [];
  const add = (section: string | null, label: string, remaining: number | null, used: number | null, resetsAt: string | null) => {
    const left = leftOf(remaining, used);
    if (left !== null) windows.push({ section, label, left, resetsAt });
  };
  if (row.fiveHour.available) add(null, "5-hour", row.fiveHour.remainingPercent, row.fiveHour.usedPercent, row.fiveHour.resetsAt);
  if (row.weekly.available) add(null, "Weekly", row.weekly.remainingPercent, row.weekly.usedPercent, row.weekly.resetsAt);
  for (const extra of row.extra) add(null, extra.label, extra.remainingPercent, extra.usedPercent, extra.resetsAt);
  for (const model of row.models ?? []) for (const window of model.windows) add(model.name, window.label, window.remainingPercent, window.usedPercent, window.resetsAt);
  return windows;
}

export function tightestWindow<T extends LimitWindow>(windows: readonly T[]): T | undefined {
  return windows.reduce<T | undefined>((low, window) => !low || window.left < low.left ? window : low, undefined);
}

export const isAtLimit = (window: LimitWindow): boolean => window.left <= AT_LIMIT_LEFT;

const windowKey = (window: LimitWindow) => `${window.section ?? ""}\u0000${window.label}`;

/** The soonest reset still ahead; past and unreadable times are skipped. */
function soonest(times: ReadonlyArray<string | null>, now: number): string | null {
  let best: { at: number; text: string } | null = null;
  for (const text of times) {
    const at = text ? Date.parse(text) : Number.NaN;
    if (Number.isFinite(at) && at > now && (!best || at < best.at)) best = { at, text: text! };
  }
  return best?.text ?? null;
}

/** `accounts`: each account's windows, empty for one that shares none. A window's reset is the soonest among the
 * accounts at their limit in it, else the soonest among all that report it. */
export function combineAccounts(accounts: ReadonlyArray<readonly LimitWindow[]>, now = Date.now()): CombinedLimits {
  const groups = new Map<string, LimitWindow[]>();
  for (const windows of accounts) {
    for (const window of windows) {
      const key = windowKey(window);
      const group = groups.get(key);
      if (group) group.push(window); else groups.set(key, [window]);
    }
  }
  const windows = [...groups.values()].map((group): CombinedWindow => {
    const limited = group.filter(isAtLimit);
    return {
      section: group[0]!.section,
      label: group[0]!.label,
      left: Math.round(group.reduce((sum, window) => sum + window.left, 0) / group.length),
      resetsAt: soonest((limited.length ? limited : group).map((window) => window.resetsAt), now),
      accounts: group.length,
      atLimit: limited.length,
    };
  });
  return {
    windows,
    low: tightestWindow(windows),
    accounts: accounts.length,
    reporting: accounts.filter((windows) => windows.length > 0).length,
    atLimit: accounts.filter((windows) => {
      const low = tightestWindow(windows);
      return low !== undefined && isAtLimit(low);
    }).length,
  };
}

/** One provider in `GET /api/growth99/usage/limits-summary`: combined numbers only, never an account's name, address,
 * id or plan. */
export interface LimitsSummaryProvider {
  /** Upstream's driver kind ("antigravityAgent", "claudeAgent", "codex", "opencodeGo"). */
  driverKind: string;
  accounts: number;
  reporting: number;
  atLimit: number;
  windows: CombinedWindow[];
}

export interface LimitsSummaryReport { fetchedAt: string; providers: LimitsSummaryProvider[] }

/** "1 of 4 at limit", "At limit", or null while no account is at its limit. */
export function atLimitText(combined: Pick<CombinedLimits, "accounts" | "atLimit">): string | null {
  if (combined.atLimit <= 0) return null;
  return combined.accounts > 1 ? `${combined.atLimit} of ${combined.accounts} at limit` : "At limit";
}
