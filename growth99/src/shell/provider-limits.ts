// Growth99 customization: one line per connected AI provider, with what is left of its tightest limit, for the nav's
// "AI limits left" card and Home's "AI limits" card. Built from the Usage page's own readings (limits-left.ts).
import type { InstanceInfo } from "@/state/store";
import { connected, groupByProvider } from "../screens/team-apps-usage/AccountLimits";
import { mergeRows, metersOf, tightest, toneOf, usageElsewhere, type LeftTone, type Meter, type PlanProvider, type PlanUsageReport, type UsageElsewhere } from "../screens/team-apps-usage/limits-left";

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
  /** The first account, for the provider's mark. */
  instance: InstanceInfo;
  /** The tightest window across the provider's accounts; undefined when none of them shares its limits. */
  low: Meter | undefined;
  tone: LeftTone;
  /** The other windows of the account with the least left, after `low`. */
  more: Meter[];
  accounts: number;
  /** Accounts at a limit (5% or less left). */
  atLimit: number;
  elsewhere: UsageElsewhere | null;
}

const metersFor = (rows: ReadonlyMap<string, PlanProvider>) => (instance: InstanceInfo): Meter[] => {
  const row = rows.get(instance.instanceId);
  return row?.ok ? metersOf(row) : [];
};

export function providerLimits(instances: readonly InstanceInfo[], ...reports: Array<PlanUsageReport | null>): ProviderLimit[] {
  const rows = mergeRows(...reports);
  const meters = metersFor(rows);
  const accounts = instances.filter((instance) => connected(instance, rows.get(instance.instanceId)));
  return groupByProvider(accounts).map((group) => {
    const each = new Map(group.accounts.map((instance) => [instance, meters(instance)]));
    const low = tightest([...each.values()].flat());
    const lowest = low ? group.accounts.find((instance) => each.get(instance)!.includes(low)) : undefined;
    const names = NAMES[group.driverKind] && group.key === group.driverKind ? NAMES[group.driverKind]! : { short: group.label, long: group.label };
    return {
      key: group.key,
      driverKind: group.driverKind,
      short: names.short,
      long: names.long,
      instance: group.accounts[0]!,
      low,
      tone: low ? toneOf(low.left) : "ok",
      more: lowest ? each.get(lowest)!.filter((meter) => meter !== low) : [],
      accounts: group.accounts.length,
      atLimit: group.accounts.filter((instance) => (tightest(each.get(instance)!)?.left ?? 100) <= 5).length,
      elsewhere: low ? null : group.accounts.map(usageElsewhere).find(Boolean) ?? null,
    };
  }).sort((a, b) => (a.low?.left ?? 101) - (b.low?.left ?? 101));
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

/** "Healthy", "Getting low", "2 at limit". */
export function providerStatus(limit: Pick<ProviderLimit, "low" | "atLimit" | "accounts">): { text: string; tone: LeftTone } {
  if (limit.atLimit > 0) return { text: limit.accounts > 1 ? `${limit.atLimit} at limit` : "At limit", tone: limit.atLimit >= limit.accounts ? "danger" : "warning" };
  if (limit.low && toneOf(limit.low.left) !== "ok") return { text: "Getting low", tone: "warning" };
  return { text: "Healthy", tone: "ok" };
}
