// Growth99 customization: one line per connected AI provider, with what is left across its accounts
// (growth99/shared/limits-combined.ts), for the nav's "AI limits left" card and Home's "AI limits" card. Admins' lines
// are built from the Usage page's own readings (limits-left.ts) and name each account; everyone else's come from the
// server's combined summary, which names none.
import type { InstanceInfo } from "@/state/store";
import { atLimitText, combineAccounts, type CombinedWindow, type LimitsSummaryProvider } from "../../shared/limits-combined";
import { connected, groupByProvider } from "../screens/team-apps-usage/AccountLimits";
import { accountName, mergeRows, metersOf, tightest, toneOf, usageElsewhere, type LeftTone, type Meter, type PlanProvider, type PlanUsageReport, type UsageElsewhere } from "../screens/team-apps-usage/limits-left";

const NAMES: Record<string, { short: string; long: string }> = {
  antigravityAgent: { short: "Gemini", long: "Google Gemini" },
  claudeAgent: { short: "Claude", long: "Anthropic Claude" },
  codex: { short: "OpenAI", long: "OpenAI" },
  grokBuild: { short: "Cursor", long: "Cursor" },
  grokAgent: { short: "xAI", long: "xAI Grok" },
  opencodeGo: { short: "OpenCode", long: "OpenCode" },
};

export interface ProviderLimit {
  key: string;
  driverKind: string;
  short: string;
  long: string;
  /** An account of the provider, for its mark; absent when this browser has none to show. */
  instance: InstanceInfo | undefined;
  /** The tightest window across the provider's accounts; undefined when none of them shares its limits. */
  low: CombinedWindow | undefined;
  tone: LeftTone;
  /** The provider's other windows across its accounts, after `low`. */
  more: CombinedWindow[];
  accounts: number;
  /** Accounts at a limit (5% or less left). */
  atLimit: number;
  /** Admins only: each account by name with its tightest window and all its windows. */
  each?: Array<{ name: string; low: Meter | undefined; meters: Meter[] }>;
  elsewhere: UsageElsewhere | null;
}

const metersFor = (rows: ReadonlyMap<string, PlanProvider>) => (instance: InstanceInfo): Meter[] => {
  const row = rows.get(instance.instanceId);
  return row?.ok ? metersOf(row) : [];
};

const namesOf = (driverKind: string, plan: boolean, label: string) => (plan && NAMES[driverKind]) || { short: label, long: label };

const byLeastLeft = (limits: ProviderLimit[]) => limits.sort((a, b) => (a.low?.left ?? 101) - (b.low?.left ?? 101));

export function providerLimits(instances: readonly InstanceInfo[], ...reports: Array<PlanUsageReport | null>): ProviderLimit[] {
  const rows = mergeRows(...reports);
  const meters = metersFor(rows);
  const accounts = instances.filter((instance) => connected(instance, rows.get(instance.instanceId)));
  return byLeastLeft(groupByProvider(accounts).map((group): ProviderLimit => {
    const each = group.accounts.map(meters);
    const combined = combineAccounts(each);
    return {
      key: group.key,
      driverKind: group.driverKind,
      ...namesOf(group.driverKind, group.key === group.driverKind, group.label),
      instance: group.accounts[0],
      low: combined.low,
      tone: combined.low ? toneOf(combined.low.left) : "ok",
      more: combined.windows.filter((window) => window !== combined.low),
      accounts: combined.accounts,
      atLimit: combined.atLimit,
      ...(group.accounts.length > 1 ? { each: group.accounts.map((instance, index) => ({ name: accountName(instance, rows.get(instance.instanceId), index), low: tightest(each[index]!), meters: each[index]! })) } : {}),
      elsewhere: combined.low ? null : group.accounts.map(usageElsewhere).find(Boolean) ?? null,
    };
  }));
}

/** The server's members' summary, with a mark from this browser's copy of an account of the same provider. */
export function providerLimitsFromSummary(providers: readonly LimitsSummaryProvider[], instances: readonly InstanceInfo[]): ProviderLimit[] {
  return byLeastLeft(providers.map((provider): ProviderLimit => {
    const low = tightest(provider.windows);
    return {
      key: provider.driverKind,
      driverKind: provider.driverKind,
      ...namesOf(provider.driverKind, true, provider.driverKind),
      instance: instances.find((instance) => instance.driverKind === provider.driverKind),
      low,
      tone: low ? toneOf(low.left) : "ok",
      more: provider.windows.filter((window) => window !== low),
      accounts: provider.accounts,
      atLimit: provider.atLimit,
      elsewhere: null,
    };
  }));
}

/** "of this session left", "of this week left", "Gemini · Weekly left". */
export function windowPhrase(meter: Meter): string {
  if (!meter.section && meter.label === "5-hour") return "of this session left";
  if (!meter.section && meter.label === "Weekly") return "of this week left";
  return `${meter.section ? `${meter.section} · ` : ""}${meter.label} left`;
}

/** "This week", "Gemini · Weekly": a window's name in the tooltip's list. */
export function windowName(meter: Meter): string {
  if (!meter.section && meter.label === "5-hour") return "This session";
  if (!meter.section && meter.label === "Weekly") return "This week";
  return meter.section ? `${meter.section} · ${meter.label}` : meter.label;
}

/** "Healthy", "Getting low", "1 of 4 at limit": a pool with one account out is not out. */
export function providerStatus(limit: Pick<ProviderLimit, "low" | "atLimit" | "accounts">): { text: string; tone: LeftTone } {
  const limited = atLimitText(limit);
  if (limited) return { text: limited, tone: limit.atLimit >= limit.accounts || (limit.low && toneOf(limit.low.left) === "danger") ? "danger" : "warning" };
  if (limit.low && toneOf(limit.low.left) !== "ok") return { text: "Getting low", tone: "warning" };
  return { text: "Healthy", tone: "ok" };
}
