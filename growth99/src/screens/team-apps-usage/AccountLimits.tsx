// Growth99 customization: the Usage page's AI accounts: which accounts count as connected, how they group by provider,
// and each account's tile with what is LEFT of every limit window and when it resets. Claude, Codex and OpenCode come
// from upstream's own reading (`/api/plan-usage`, as Settings → Spending); Antigravity from Google's `agy usage`
// (`/api/growth99/usage/limits`), read on its own so a slow CLI never holds the other rows.
import { useCallback, useEffect, useMemo } from "react";

import { engineDisplayName } from "@/lib/engine-name";
import { api } from "@/state/api";
import { formatTokens } from "@/lib/usage";
import { formatCost } from "@/lib/usage-trace";
import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import {
  accountName, byMostConstrained, limitsLabel, mergeRows, meterName, metersOf, resetClock, resetIn, toneOf, usageElsewhere, whyNoLimits,
  type Meter, type PlanProvider, type PlanUsageReport,
} from "./limits-left";
import { combineAccounts } from "../../../shared/limits-combined";
import { planProviderLabel } from "../../pool/provider-label";
import { readShared, useSharedRead } from "../../shared-read";

export const GROWTH99_LIMITS_PATH = "/api/growth99/usage/limits";

interface Read<T> { value: T | null; error: string | null; loading: boolean }

export interface LimitReports {
  plan: Read<PlanUsageReport>;
  antigravity: Read<PlanUsageReport>;
  refresh(): void;
}

/** The server keeps plan usage 45 seconds and Antigravity's 5 minutes; the nav, Home, Settings and Usage share one read. */
const LIMITS_FRESH_MS = 60_000;

function useRead(path: string, enabled: boolean): [Read<PlanUsageReport>, (refresh: boolean) => void] {
  const { value, error, loading } = useSharedRead<PlanUsageReport>(enabled ? path : null, { freshMs: LIMITS_FRESH_MS });
  const load = useCallback((refresh: boolean) => {
    readShared(path, refresh ? { force: true, url: `${path}?refresh=1` } : { maxAgeMs: LIMITS_FRESH_MS }).catch(() => {});
  }, [path]);
  return [{ value, error, loading }, load];
}

/** Both limit reads, for the page's summary and the accounts card. */
export function useLimitReports(admin: boolean): LimitReports {
  const [plan, loadPlan] = useRead("/api/plan-usage", admin);
  const [antigravity, loadAntigravity] = useRead(GROWTH99_LIMITS_PATH, admin);
  const grokPending = plan.value?.grokPending === true;
  useEffect(() => {
    if (!grokPending) return;
    let active = true;
    api("/api/plan-usage?grok=1", { background: true })
      .then(() => (active ? readShared("/api/plan-usage", { force: true, background: true }) : undefined))
      .catch(() => {});
    return () => { active = false; };
  }, [grokPending]);
  const refresh = useCallback(() => { loadPlan(true); loadAntigravity(true); }, [loadPlan, loadAntigravity]);
  return { plan, antigravity, refresh };
}

function MeterLine({ meter, now }: { meter: Meter; now: number }) {
  const clock = resetClock(meter.resetsAt, now);
  const relative = resetIn(meter.resetsAt, now);
  return (
    <li className="g99-limit-line" data-tone={toneOf(meter.left)}>
      <span className="g99-limit-line-text">
        <span className="g99-limit-line-label">{meter.label}</span>
        <span className="g99-limit-line-left"><strong>{`${meter.left}%`}</strong> left</span>
        {clock && <span className="g99-limit-line-reset" title={relative ?? undefined}>{`resets ${clock}`}</span>}
      </span>
      <span className="g99-limit-bar" role="meter" aria-label={`${meterName(meter)} left`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={meter.left}
        aria-valuetext={`${meter.left}% left${relative ? `, ${relative}` : ""}`}>
        <span style={{ width: `${Math.max(meter.left, meter.left > 0 ? 2 : 0)}%` }} />
      </span>
    </li>
  );
}

function Meters({ meters }: { meters: Meter[] }) {
  const now = Date.now();
  const sections = [...new Set(meters.map((meter) => meter.section))];
  return (
    <div className="g99-limit-sections">
      {sections.map((section) => (
        <div key={section ?? ""} className="g99-limit-section">
          {section !== null && <span className="g99-limit-section-title">{section}</span>}
          <ul className="g99-limit-lines">
            {meters.filter((meter) => meter.section === section).map((meter) => <MeterLine key={meterName(meter)} meter={meter} now={now} />)}
          </ul>
        </div>
      ))}
    </div>
  );
}

export interface AccountUsage { turns: number; tokens: number; costUsd: number; unpriced: number }

/** What an account used in the page's period, from `/api/growth99/usage/accounts`. */
const NO_USAGE: Record<string, AccountUsage> = {};

export function useAccountUsage(admin: boolean, range: { from: string; to: string }, version = 0): Record<string, AccountUsage> {
  const path = admin ? `/api/growth99/usage/accounts?from=${range.from.slice(0, 10)}&to=${range.to.slice(0, 10)}` : null;
  return useSharedRead<{ accounts: Record<string, AccountUsage> }>(path, { version }).value?.accounts ?? NO_USAGE;
}

export function usageLine(usage: AccountUsage | undefined): string {
  if (!usage?.turns) return "Not used in this period";
  const turns = `${usage.turns.toLocaleString()} ${usage.turns === 1 ? "turn" : "turns"}`;
  if (usage.costUsd > 0) return `${formatCost(usage.costUsd)}${usage.unpriced ? "+" : ""} · ${turns} this period`;
  return `${formatTokens(usage.tokens)} tokens · ${turns} this period`;
}

export interface Shown { instances: InstanceInfo[]; rows: Map<string, PlanProvider>; providers: ProviderGroup[] }

export function useShown(reports: LimitReports): Shown {
  const instances = useStoreSelector((state) => state.instances);
  const plan = reports.plan.value, antigravity = reports.antigravity.value;
  return useMemo(() => {
    const rows = mergeRows(plan, antigravity);
    const accounts = instances.filter((instance) => connected(instance, rows.get(instance.instanceId)));
    return { instances: accounts, rows, providers: groupByProvider(accounts) };
  }, [instances, plan, antigravity]);
}

export const rowMeters = (rows: ReadonlyMap<string, PlanProvider>) => (instance: InstanceInfo): Meter[] => {
  const row = rows.get(instance.instanceId);
  return row?.ok ? metersOf(row) : [];
};

/** Each provider's tightest window across its accounts, at the top of the Usage page. */
export function LimitsSummary({ reports }: { reports: LimitReports }) {
  const { rows, providers } = useShown(reports);
  const lows = providers.flatMap((group) => {
    const low = combineAccounts(group.accounts.map(rowMeters(rows))).low;
    return low ? [{ group, low }] : [];
  }).sort((a, b) => a.low.left - b.low.left);
  if (!lows.length) return null;
  return (
    <section className="g99-limits-summary" aria-label="Limits left">
      <span className="g99-limits-summary-title">Limits</span>
      <ul>
        {lows.map(({ group, low }) => (
          <li key={group.key} data-tone={toneOf(low.left)}>
            <span className="g99-limits-summary-name">{group.label}</span>
            <span>{`${meterName(low)} · `}<strong>{`${low.left}%`}</strong>{" left"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface ProviderGroup { key: string; driverKind: string; label: string; accounts: InstanceInfo[] }

/** Signed in and running here, or reporting limits: an installed AI nobody signed in to is not a connected account. */
export function connected(instance: InstanceInfo, row: PlanProvider | undefined): boolean {
  if (instance.readOnly) return false;
  if (row?.ok) return true;
  return instance.snapshot.state === "available" && instance.snapshot.authenticated === true;
}

/** Plan sign-ins group by provider (every Antigravity account together); a pay-per-use key or a custom endpoint is its
 * own provider, named as it is in Settings → AI (an OpenAI-compatible key for Gemini is "Google Gemini", not OpenAI). */
export function groupByProvider(accounts: readonly InstanceInfo[]): ProviderGroup[] {
  const groups = new Map<string, ProviderGroup>();
  for (const instance of accounts) {
    const plan = planProviderLabel(instance);
    const key = plan ? instance.driverKind : `${instance.driverKind}:${engineDisplayName(instance)}`;
    const group = groups.get(key) ?? { key, driverKind: instance.driverKind, label: plan ?? engineDisplayName(instance), accounts: [] };
    group.accounts.push(instance);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export type NoLimitsState = Parameters<typeof whyNoLimits>[2];

export function readState(reports: LimitReports): NoLimitsState {
  return {
    reading: !reports.plan.value && !reports.plan.error,
    grokReading: reports.plan.value?.grokPending === true,
    antigravityReading: !reports.antigravity.value && !reports.antigravity.error,
    antigravityFailed: Boolean(reports.antigravity.error),
  };
}

/** Every account of a provider, the least left first: each limit window, what it used this period and its bots. */
export function AccountTiles({ group, rows, state, using, usage, id }: {
  group: ProviderGroup;
  rows: ReadonlyMap<string, PlanProvider>;
  state: NoLimitsState;
  using(instanceId: string): number;
  usage(instanceId: string): AccountUsage | undefined;
  id?: string;
}) {
  const metersFor = rowMeters(rows);
  const order = new Map(group.accounts.map((instance, index) => [instance, index]));
  return (
    <div id={id} className="g99-limits-grid">
      {byMostConstrained(group.accounts, metersFor).map((instance) => {
        const row = rows.get(instance.instanceId);
        const meters = metersFor(instance);
        const bots = using(instance.instanceId);
        const name = accountName(instance, row, order.get(instance) ?? 0);
        const email = instance.snapshot.account?.email?.trim() || row?.email?.trim();
        const elsewhere = meters.length ? null : usageElsewhere(instance);
        return (
          <article key={instance.instanceId} className="g99-limit-tile" aria-label={limitsLabel(`${group.label} · ${name}`, meters)}>
            <header className="g99-limit-head">
              <span className="g99-limit-name">{name}</span>
              {row?.plan && <span className="g99-limit-chip">{row.plan}</span>}
            </header>
            {email && email !== name && <span className="g99-usage-caption g99-limit-email">{email}</span>}
            {meters.length ? <Meters meters={meters} />
              : elsewhere ? (
                <span className="g99-limit-empty">
                  {`${elsewhere.text} `}
                  <a href={elsewhere.url} target="_blank" rel="noreferrer" className="g99-link">{elsewhere.link}</a>
                </span>
              )
              : <span className="g99-limit-empty">{whyNoLimits(instance, row, state)}</span>}
            <span className="g99-limit-usage">{usageLine(usage(instance.instanceId))}</span>
            <span className="g99-limit-foot">{bots ? `${bots} ${bots === 1 ? "bot uses" : "bots use"} it` : "No bot uses it as its model"}</span>
          </article>
        );
      })}
    </div>
  );
}
