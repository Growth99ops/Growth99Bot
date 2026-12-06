// Growth99 customization: what is LEFT of each AI account's limits, as the Usage page shows it. Rows come in upstream's
// `/api/plan-usage` shape (Claude, Codex, OpenCode) and from `/api/growth99/usage/limits` (Antigravity).
import type { InstanceInfo } from "@/state/store";

export interface PlanWindow { available: boolean; remainingPercent: number | null; usedPercent: number | null; resetsAt: string | null }
export interface PlanExtra { label: string; remainingPercent: number; usedPercent: number; resetsAt: string | null }
export interface PlanProvider {
  id: string;
  name: string;
  driver: string;
  plan: string | null;
  ok: boolean;
  error: string | null;
  fiveHour: PlanWindow;
  weekly: PlanWindow;
  extra: PlanExtra[];
  models?: Array<{ name: string; windows: PlanExtra[] }>;
  email?: string;
}
export interface PlanUsageReport { fetchedAt: string; providers: PlanProvider[] }

/** One limit window; `section` is the model group it belongs to (Antigravity's "Gemini"), null for the account's own. */
export interface Meter { section: string | null; label: string; left: number; resetsAt: string | null }

export type LeftTone = "ok" | "warning" | "danger";

const leftOf = (remaining: number | null, used: number | null): number | null => {
  const value = remaining ?? (used === null ? null : 100 - used);
  return value === null || !Number.isFinite(value) ? null : Math.round(Math.min(100, Math.max(0, value)));
};

export function metersOf(row: PlanProvider): Meter[] {
  const meters: Meter[] = [];
  const add = (section: string | null, label: string, remaining: number | null, used: number | null, resetsAt: string | null) => {
    const left = leftOf(remaining, used);
    if (left !== null) meters.push({ section, label, left, resetsAt });
  };
  if (row.fiveHour.available) add(null, "5-hour", row.fiveHour.remainingPercent, row.fiveHour.usedPercent, row.fiveHour.resetsAt);
  if (row.weekly.available) add(null, "Weekly", row.weekly.remainingPercent, row.weekly.usedPercent, row.weekly.resetsAt);
  for (const extra of row.extra) add(null, extra.label, extra.remainingPercent, extra.usedPercent, extra.resetsAt);
  for (const model of row.models ?? []) for (const window of model.windows) add(model.name, window.label, window.remainingPercent, window.usedPercent, window.resetsAt);
  return meters;
}

/** Plenty, getting low (25% or less), out (5% or less). */
export const toneOf = (left: number): LeftTone => left <= 5 ? "danger" : left <= 25 ? "warning" : "ok";

export const meterName = (meter: Meter): string => meter.section ? `${meter.section} · ${meter.label}` : meter.label;

/** "2:30 PM" today, "Thu 2:30 PM" this week, "Dec 12" later; null once it has passed or when nothing resets. */
export function resetClock(resetsAt: string | null, now = Date.now()): string | null {
  if (!resetsAt) return null;
  const at = new Date(resetsAt);
  if (!Number.isFinite(at.getTime()) || at.getTime() <= now) return null;
  const time = at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (at.toDateString() === new Date(now).toDateString()) return time;
  if (at.getTime() - now < 6 * 86_400_000) return `${at.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
  return at.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "resets in 3h 20m", for the tooltip beside the clock time. */
export function resetIn(resetsAt: string | null, now = Date.now()): string | null {
  if (!resetsAt) return null;
  const minutes = Math.floor((Date.parse(resetsAt) - now) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 1) return "resets in under a minute";
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), mins = minutes % 60;
  return `resets in ${days ? `${days}d ${hours}h` : hours ? `${hours}h ${mins}m` : `${mins}m`}`;
}

/** "5-hour · 98% left · resets 2:30 PM". */
export function meterText(meter: Meter, now = Date.now()): string {
  const clock = resetClock(meter.resetsAt, now);
  return `${meterName(meter)} · ${meter.left}% left${clock ? ` · resets ${clock}` : ""}`;
}

/** "Claude usage: 5-hour 98% left, Weekly 6% left". */
export function limitsLabel(name: string, meters: readonly Meter[]): string {
  return meters.length ? `${name} usage: ${meters.map((meter) => `${meterName(meter)} ${meter.left}% left`).join(", ")}` : `${name} usage: limits not shown`;
}

export function tightest(meters: readonly Meter[]): Meter | undefined {
  return meters.reduce<Meter | undefined>((low, meter) => !low || meter.left < low.left ? meter : low, undefined);
}

/** Accounts whose tightest window has the least left come first; accounts with no limits shown go last. */
export function byMostConstrained<T>(items: readonly T[], metersOfItem: (item: T) => readonly Meter[]): T[] {
  const lowest = (item: T) => tightest(metersOfItem(item))?.left ?? Number.POSITIVE_INFINITY;
  return items.map((item, at) => ({ item, at, low: lowest(item) })).sort((a, b) => a.low - b.low || a.at - b.at).map(({ item }) => item);
}

/** Upstream's rows, then Growth99's: a Growth99 row for the same account replaces upstream's. */
export function mergeRows(...reports: Array<PlanUsageReport | null>): Map<string, PlanProvider> {
  const rows = new Map<string, PlanProvider>();
  for (const report of reports) for (const row of report?.providers ?? []) rows.set(row.id, row);
  return rows;
}

export interface UsageElsewhere { text: string; link: string; url: string }

/** Providers that give this app no remaining usage; their own page shows it. Upstream links the same pages. */
export function usageElsewhere(instance: InstanceInfo): UsageElsewhere | null {
  if (instance.driverKind === "grokBuild") {
    return { text: "Grok Build doesn't share its remaining usage with this app. Cursor shows it on the account's dashboard.", link: "Open the Cursor dashboard", url: "https://cursor.com/dashboard" };
  }
  if (instance.driverKind === "codex" && instance.snapshot.chatgptPlan === true) {
    return { text: "OpenAI doesn't share remaining usage with apps signed in with Continue with ChatGPT.", link: "Open ChatGPT's Usage page", url: "https://chatgpt.com/#settings/Usage" };
  }
  return null;
}

const SETTINGS_NAME: Record<string, string> = { claude: "Claude", codex: "ChatGPT and Codex", opencode: "OpenCode" };

/** Claude reads no plan usage for a sign-in token set in the server's environment; its bots run normally. */
export const CLAUDE_TOKEN_LIMITS = "Limits aren't shown for a Claude sign-in token from the server's environment (CLAUDE_CODE_OAUTH_TOKEN). To see them, add a Claude account in Settings → AI → Claude and sign it in, or start the server without that token and sign in there. Its bots still run.";

export function claudeTokenSignIn(instance: Pick<InstanceInfo, "driverKind" | "snapshot">): boolean {
  return instance.driverKind === "claudeAgent" && instance.snapshot.account?.method === "token";
}

/** Why an account shows no limits, in plain words. `antigravityReading`: its row from `agy usage` is still on its way. */
export function whyNoLimits(instance: InstanceInfo, row: PlanProvider | undefined, state: { reading: boolean; antigravityReading: boolean; antigravityFailed: boolean }): string {
  if (claudeTokenSignIn(instance) && !row?.ok) return CLAUDE_TOKEN_LIMITS;
  if (row && !row.ok) {
    if (row.driver === "antigravity" && row.error) return row.error;
    const settings = SETTINGS_NAME[row.driver];
    if (settings && /sign in again/iu.test(row.error ?? "")) return `Sign in again in Settings → AI → ${settings} to see its limits.`;
    return `Couldn't read its limits right now${row.error ? ` (${row.error})` : ""}. Its bots still run.`;
  }
  if (instance.driverKind === "antigravityAgent" && !row) {
    if (state.antigravityReading) return "Reading limits…";
    if (state.antigravityFailed) return "Couldn't read Antigravity's limits. Try Refresh.";
  }
  if (state.reading) return "Reading limits…";
  if (instance.access === "api" || instance.access === "custom") return "Pay-per-use key: no plan limits, billed per use.";
  if (instance.snapshot.authenticated === false) return "Signed out. Sign in again in Settings → AI.";
  return "This provider does not share its plan limits.";
}
