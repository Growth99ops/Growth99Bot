// Growth99 customization: the Usage page's AI accounts. One row per provider that has a connected account; opening it
// shows each of its accounts with what is LEFT of every limit window and when it resets. Claude, Codex and OpenCode
// come from upstream's own reading (`/api/plan-usage`, as Settings → Spending); Antigravity from Google's `agy usage`
// (`/api/growth99/usage/limits`), read on its own so a slow CLI never holds the other rows.
import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

import { engineDisplayName } from "@/lib/engine-name";
import { formatTokens } from "@/lib/usage";
import { formatCost } from "@/lib/usage-trace";
import { api } from "@/state/store";
import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { poolOn, useAccountPool, setAccountPool, POOL_PATH, type PoolSettings } from "../../pool/pool-settings";
import {
  byMostConstrained, limitsLabel, mergeRows, meterName, metersOf, resetClock, resetIn, tightest, toneOf, usageElsewhere, whyNoLimits,
  type Meter, type PlanProvider, type PlanUsageReport,
} from "./limits-left";

export const GROWTH99_LIMITS_PATH = "/api/growth99/usage/limits";

interface Read<T> { value: T | null; error: string | null; loading: boolean }

export interface LimitReports {
  plan: Read<PlanUsageReport>;
  antigravity: Read<PlanUsageReport>;
  refresh(): void;
}

const message = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

function useRead(path: string, enabled: boolean): [Read<PlanUsageReport>, (refresh: boolean) => void] {
  const [read, setRead] = useState<Read<PlanUsageReport>>({ value: null, error: null, loading: false });
  const load = useCallback((refresh: boolean) => {
    setRead((now) => ({ ...now, loading: true }));
    api<PlanUsageReport>(`${path}${refresh ? "?refresh=1" : ""}`)
      .then((value) => setRead({ value, error: null, loading: false }))
      .catch((cause: unknown) => setRead((now) => ({ ...now, error: message(cause), loading: false })));
  }, [path]);
  useEffect(() => { if (enabled) load(false); }, [enabled, load]);
  return [read, load];
}

/** Both limit reads, for the page's summary and the accounts card. */
export function useLimitReports(admin: boolean): LimitReports {
  const [plan, loadPlan] = useRead("/api/plan-usage", admin);
  const [antigravity, loadAntigravity] = useRead(GROWTH99_LIMITS_PATH, admin);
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

interface AccountUsage { turns: number; tokens: number; costUsd: number; unpriced: number }

/** What an account used in the page's period, from `/api/growth99/usage/accounts`. */
function useAccountUsage(admin: boolean, range: { from: string; to: string }): Record<string, AccountUsage> {
  const [usage, setUsage] = useState<Record<string, AccountUsage>>({});
  useEffect(() => {
    if (!admin) return;
    let current = true;
    void api<{ accounts: Record<string, AccountUsage> }>(`/api/growth99/usage/accounts?from=${range.from.slice(0, 10)}&to=${range.to.slice(0, 10)}`)
      .then((answer) => { if (current) setUsage(answer.accounts); })
      .catch(() => {});
    return () => { current = false; };
  }, [admin, range.from, range.to]);
  return usage;
}

export function usageLine(usage: AccountUsage | undefined): string {
  if (!usage?.turns) return "Not used in this period";
  const turns = `${usage.turns.toLocaleString()} ${usage.turns === 1 ? "turn" : "turns"}`;
  if (usage.costUsd > 0) return `${formatCost(usage.costUsd)}${usage.unpriced ? "+" : ""} · ${turns} this period`;
  return `${formatTokens(usage.tokens)} tokens · ${turns} this period`;
}

interface Shown { instances: InstanceInfo[]; rows: Map<string, PlanProvider>; providers: ProviderGroup[] }

function useShown(reports: LimitReports): Shown {
  const instances = useStoreSelector((state) => state.instances);
  const rows = mergeRows(reports.plan.value, reports.antigravity.value);
  const accounts = instances.filter((instance) => connected(instance, rows.get(instance.instanceId)));
  return { instances: accounts, rows, providers: groupByProvider(accounts) };
}

const rowMeters = (rows: ReadonlyMap<string, PlanProvider>) => (instance: InstanceInfo): Meter[] => {
  const row = rows.get(instance.instanceId);
  return row?.ok ? metersOf(row) : [];
};

/** The tightest window of each provider, at the top of the Usage page. */
export function LimitsSummary({ reports }: { reports: LimitReports }) {
  const { rows, providers } = useShown(reports);
  const lows = providers.flatMap((group) => {
    const low = tightest(group.accounts.flatMap(rowMeters(rows)));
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

export function AccountLimits({ admin, range, reports }: { admin: boolean; range: { from: string; to: string }; reports: LimitReports }) {
  const bots = useStoreSelector((state) => state.bots);
  const pool = useAccountPool();
  const accountUsage = useAccountUsage(admin, range);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { instances: accounts, rows, providers } = useShown(reports);
  const loading = reports.plan.loading || reports.antigravity.loading;
  const error = saveError ?? reports.plan.error;

  const saveOthers = async (otherProviders: boolean) => {
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ otherProviders }) }));
      setSaveError(null);
    } catch (cause) {
      setSaveError(message(cause));
    }
  };

  const anyPooled = accounts.some((instance) => poolOn(pool, instance.driverKind));
  const state = {
    reading: !reports.plan.value && !reports.plan.error,
    antigravityReading: !reports.antigravity.value && !reports.antigravity.error,
    antigravityFailed: Boolean(reports.antigravity.error),
  };

  return (
    <section className="g99-usage-card" aria-labelledby="g99-usage-accounts" data-growth99="ai-accounts">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-accounts">AI accounts and limits</h2>
        {admin && <button type="button" className="g99-link" disabled={loading} onClick={reports.refresh}>{loading ? "Refreshing…" : "Refresh"}</button>}
      </div>
      <p className="g99-usage-intro">What is left of each connected account&apos;s limits, and when each one resets. The account with the least left shows first.</p>
      {!admin && <p className="g99-usage-intro">Only admins see each account&apos;s limits.</p>}
      {error && <p role="alert" className="g99-usage-intro text-danger">{error}</p>}
      {admin && (
        <div className="g99-providers">
          {providers.map((group) => (
            <ProviderRow key={group.key} group={group} rows={rows} usage={(id) => accountUsage[id]} defaultOpen={providers.length <= 2} pooled={poolOn(pool, group.driverKind)} state={state}
              using={(instanceId) => bots.filter((bot) => !bot.hidden && bot.modelSelection?.instanceId === instanceId).length} />
          ))}
          {!providers.length && <p className="g99-usage-intro">{reports.plan.value || reports.plan.error ? "No AI account is connected yet." : "Reading accounts…"}</p>}
        </div>
      )}
      {admin && anyPooled && (
        <label className="g99-pool-row">
          <input type="checkbox" checked={pool.otherProviders} onChange={(event) => void saveOthers(event.target.checked)} />
          <span className="g99-pool-text">
            <span className="g99-pool-title">Also use other providers</span>
            <span className="g99-usage-caption">When every account of a pooled provider is limited, try other providers&apos; accounts on their default model.</span>
          </span>
        </label>
      )}
    </section>
  );
}

interface ProviderGroup { key: string; driverKind: string; label: string; accounts: InstanceInfo[] }

const PROVIDER_LABEL: Record<string, string> = {
  antigravityAgent: "Antigravity (Google)",
  claudeAgent: "Claude",
  codex: "ChatGPT and Codex",
  grokAgent: "Grok",
  grokBuild: "Grok Build (Cursor)",
  opencodeGo: "OpenCode",
};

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
    const plan = PROVIDER_LABEL[instance.driverKind] !== undefined && instance.access !== "api" && instance.access !== "custom";
    const key = plan ? instance.driverKind : `${instance.driverKind}:${engineDisplayName(instance)}`;
    const group = groups.get(key) ?? { key, driverKind: instance.driverKind, label: plan ? PROVIDER_LABEL[instance.driverKind]! : engineDisplayName(instance), accounts: [] };
    group.accounts.push(instance);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function ProviderRow({ group, rows, pooled, state, using, usage, defaultOpen }: {
  group: ProviderGroup;
  usage(instanceId: string): AccountUsage | undefined;
  defaultOpen: boolean;
  rows: ReadonlyMap<string, PlanProvider>;
  pooled: boolean;
  state: Parameters<typeof whyNoLimits>[2];
  using(instanceId: string): number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const metersFor = rowMeters(rows);
  const low = tightest(group.accounts.flatMap(metersFor));
  const count = `${group.accounts.length} ${group.accounts.length === 1 ? "account" : "accounts"}`;
  const bodyId = `g99-provider-${group.key.replace(/[^\w-]/g, "-")}`;
  return (
    <div className="g99-provider" data-open={open ? "" : undefined}>
      <button type="button" className="g99-provider-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((now) => !now)}>
        <ChevronRight size={16} aria-hidden="true" className="g99-provider-chevron" />
        <span className="g99-provider-name">{group.label}</span>
        <span className="g99-provider-meta">{count}</span>
        {pooled && group.accounts.length > 1 && <span className="g99-limit-chip" data-kind="pool">Pool</span>}
        {low && (
          <span className="g99-provider-lowest" data-tone={toneOf(low.left)}>
            <span className="g99-provider-lowest-text">{`Lowest: ${low.left}% left · ${meterName(low)}`}</span>
            <span aria-hidden="true" className="g99-limit-bar"><span style={{ width: `${Math.max(low.left, low.left > 0 ? 2 : 0)}%` }} /></span>
          </span>
        )}
      </button>
      {open && (
        <div id={bodyId} className="g99-limits-grid">
          {byMostConstrained(group.accounts, metersFor).map((instance) => {
            const row = rows.get(instance.instanceId);
            const meters = metersFor(instance);
            const bots = using(instance.instanceId);
            const email = instance.snapshot.account?.email?.trim() || row?.email;
            const elsewhere = meters.length ? null : usageElsewhere(instance);
            return (
              <article key={instance.instanceId} className="g99-limit-tile" aria-label={limitsLabel(email ? `${group.label} · ${email}` : group.label, meters)}>
                <header className="g99-limit-head">
                  <span className="g99-limit-name">{email || engineDisplayName(instance)}</span>
                  {row?.plan && <span className="g99-limit-chip">{row.plan}</span>}
                </header>
                {email && <span className="g99-usage-caption g99-limit-email">{engineDisplayName(instance)}</span>}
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
      )}
    </div>
  );
}
