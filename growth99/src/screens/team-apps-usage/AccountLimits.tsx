// Growth99 customization: the Usage page's AI accounts. One row per provider that has a connected account; opening it
// shows each of its accounts with what is left of every limit window. Limits come from upstream's own reading
// (`/api/plan-usage`, the same as Settings → Spending); an account that provider does not report says why.
import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

import { engineDisplayName } from "@/lib/engine-name";
import { formatTokens } from "@/lib/usage";
import { formatCost } from "@/lib/usage-trace";
import { api } from "@/state/store";
import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { poolOn, useAccountPool, setAccountPool, POOL_PATH, type PoolSettings } from "../../pool/pool-settings";

interface PlanWindow { available: boolean; remainingPercent: number | null; usedPercent: number | null; resetsAt: string | null }
interface PlanExtra { label: string; remainingPercent: number; usedPercent: number; resetsAt: string | null }
interface PlanProvider {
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
}
interface PlanUsageReport { fetchedAt: string; providers: PlanProvider[] }

export interface Meter { label: string; usedPercent: number; resetsAt: string | null }

export function metersOf(row: PlanProvider): Meter[] {
  const meters: Meter[] = [];
  const add = (label: string, window: PlanWindow) => {
    if (window.available && window.usedPercent !== null) meters.push({ label, usedPercent: window.usedPercent, resetsAt: window.resetsAt });
  };
  add("5-hour", row.fiveHour);
  add("Weekly", row.weekly);
  for (const extra of row.extra) meters.push({ label: extra.label, usedPercent: extra.usedPercent, resetsAt: extra.resetsAt });
  for (const model of row.models ?? []) for (const window of model.windows) meters.push({ label: `${model.name} · ${window.label}`, usedPercent: window.usedPercent, resetsAt: window.resetsAt });
  return meters;
}

export function resetText(resetsAt: string | null, now = Date.now()): string | null {
  if (!resetsAt) return null;
  const minutes = Math.floor((Date.parse(resetsAt) - now) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 1) return "resets in under a minute";
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), mins = minutes % 60;
  return `resets in ${days ? `${days}d ${hours}h` : hours ? `${hours}h ${mins}m` : `${mins}m`}`;
}

function whyNoLimits(instance: InstanceInfo, row: PlanProvider | undefined): string {
  if (row && !row.ok) return `Limits not readable right now (${row.error ?? "no answer"}). Its bots still run; sign it in again in Settings → AI to read them.`;
  if (instance.access === "api" || instance.access === "custom") return "Pay-per-use key: no plan limits, billed per use.";
  if (instance.snapshot.authenticated === false) return "Signed out. Sign in again in Settings → AI.";
  return "This provider does not share its plan limits.";
}

function resetClock(resetsAt: string | null, now = Date.now()): string | null {
  if (!resetsAt) return null;
  const at = new Date(resetsAt);
  if (!Number.isFinite(at.getTime()) || at.getTime() < now) return null;
  const time = at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const today = new Date(now);
  const sameDay = at.toDateString() === today.toDateString();
  if (sameDay) return `today ${time}`;
  const days = (at.getTime() - now) / 86_400_000;
  return `${at.toLocaleDateString(undefined, days < 6 ? { weekday: "short" } : { month: "short", day: "numeric" })} ${time}`;
}

type MeterTone = "ok" | "warning" | "danger";
const toneOf = (left: number): MeterTone => left <= 10 ? "danger" : left <= 30 ? "warning" : "ok";
const leftOf = (meter: Meter) => 100 - Math.min(100, Math.max(0, Math.round(meter.usedPercent)));

function MeterRow({ meter, compact = false }: { meter: Meter; compact?: boolean }) {
  const left = leftOf(meter);
  const reset = resetText(meter.resetsAt);
  const clock = resetClock(meter.resetsAt);
  return (
    <div className="g99-limit-meter" data-tone={toneOf(left)} data-compact={compact ? "" : undefined}>
      <div className="g99-limit-meter-head">
        <span className="g99-limit-meter-label">{meter.label}</span>
        <span className="g99-limit-meter-left"><strong>{`${left}%`}</strong> left</span>
      </div>
      <div className="g99-limit-bar" role="meter" aria-label={`${meter.label} left`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={left}
        aria-valuetext={`${left}% left${reset ? `, ${reset}` : ""}`}>
        <div style={{ width: `${Math.max(left, left > 0 ? 2 : 0)}%` }} />
      </div>
      {reset && (
        <span className="g99-limit-reset">
          <svg aria-hidden="true" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v5l3 2" />
          </svg>
          {`${reset[0]!.toUpperCase()}${reset.slice(1)}${clock ? ` · ${clock}` : ""}`}
        </span>
      )}
    </div>
  );
}

const PRIMARY_WINDOWS = new Set(["5-hour", "Weekly"]);

function Meters({ meters }: { meters: Meter[] }) {
  const primary = meters.filter((meter) => PRIMARY_WINDOWS.has(meter.label));
  const more = meters.filter((meter) => !PRIMARY_WINDOWS.has(meter.label));
  return (
    <>
      {primary.length > 0 && <div className="g99-limit-windows">{primary.map((meter) => <MeterRow key={meter.label} meter={meter} />)}</div>}
      {more.length > 0 && (
        <div className="g99-limit-more">
          {primary.length > 0 && <span className="g99-limit-more-title">Other limits</span>}
          {more.map((meter) => <MeterRow key={meter.label} meter={meter} compact />)}
        </div>
      )}
    </>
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

export function AccountLimits({ admin, range }: { admin: boolean; range: { from: string; to: string } }) {
  const instances = useStoreSelector((state) => state.instances);
  const bots = useStoreSelector((state) => state.bots);
  const pool = useAccountPool();
  const accountUsage = useAccountUsage(admin, range);
  const [report, setReport] = useState<PlanUsageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      setReport(await api<PlanUsageReport>(`/api/plan-usage${refresh ? "?refresh=1" : ""}`));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { if (admin) void load(); }, [admin, load]);

  const saveOthers = async (otherProviders: boolean) => {
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ otherProviders }) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const rows = new Map((report?.providers ?? []).map((row) => [row.id, row]));
  const accounts = instances.filter((instance) => connected(instance, rows.get(instance.instanceId)));
  const providers = groupByProvider(accounts);
  const anyPooled = accounts.some((instance) => poolOn(pool, instance.driverKind));

  return (
    <section className="g99-usage-card" aria-labelledby="g99-usage-accounts" data-growth99="ai-accounts">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-accounts">AI accounts and limits</h2>
        {admin && <button type="button" className="g99-link" disabled={loading} onClick={() => void load(true)}>{loading ? "Refreshing…" : "Refresh"}</button>}
      </div>
      <p className="g99-usage-intro">Each connected provider. Open one to see its accounts and what is left before each limit resets.</p>
      {!admin && <p className="g99-usage-intro">Only admins see each account&apos;s limits.</p>}
      {error && <p role="alert" className="g99-usage-intro text-danger">{error}</p>}
      {admin && (
        <div className="g99-providers">
          {providers.map((group) => (
            <ProviderRow key={group.key} group={group} rows={rows} usage={(id) => accountUsage[id]} defaultOpen={providers.length === 1} pooled={poolOn(pool, group.driverKind)} reading={!report && !error}
              using={(instanceId) => bots.filter((bot) => !bot.hidden && bot.modelSelection?.instanceId === instanceId).length} />
          ))}
          {!providers.length && <p className="g99-usage-intro">{report || error ? "No AI account is connected yet." : "Reading accounts…"}</p>}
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

function ProviderRow({ group, rows, pooled, reading, using, usage, defaultOpen }: {
  group: ProviderGroup;
  usage(instanceId: string): AccountUsage | undefined;
  defaultOpen: boolean;
  rows: ReadonlyMap<string, PlanProvider>;
  pooled: boolean;
  reading: boolean;
  using(instanceId: string): number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const tightest = group.accounts.flatMap((instance) => { const row = rows.get(instance.instanceId); return row?.ok ? metersOf(row) : []; })
    .sort((a, b) => b.usedPercent - a.usedPercent)[0];
  const count = `${group.accounts.length} ${group.accounts.length === 1 ? "account" : "accounts"}`;
  const lowest = tightest ? leftOf(tightest) : null;
  const bodyId = `g99-provider-${group.key.replace(/[^\w-]/g, "-")}`;
  return (
    <div className="g99-provider" data-open={open ? "" : undefined}>
      <button type="button" className="g99-provider-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((now) => !now)}>
        <ChevronRight size={16} aria-hidden="true" className="g99-provider-chevron" />
        <span className="g99-provider-name">{group.label}</span>
        <span className="g99-provider-meta">{count}</span>
        {pooled && group.accounts.length > 1 && <span className="g99-limit-chip" data-kind="pool">Pool</span>}
        {tightest && lowest !== null && (
          <span className="g99-provider-lowest" data-tone={toneOf(lowest)}>
            <span className="g99-provider-lowest-text">{`Lowest: ${lowest}% left · ${tightest.label}`}</span>
            <span aria-hidden="true" className="g99-limit-bar"><span style={{ width: `${Math.max(lowest, lowest > 0 ? 2 : 0)}%` }} /></span>
          </span>
        )}
      </button>
      {open && (
        <div id={bodyId} className="g99-limits-grid">
          {group.accounts.map((instance) => {
            const row = rows.get(instance.instanceId);
            const meters = row?.ok ? metersOf(row) : [];
            const bots = using(instance.instanceId);
            const email = instance.snapshot.account?.email?.trim();
            return (
              <article key={instance.instanceId} className="g99-limit-tile">
                <header className="g99-limit-head">
                  <span className="g99-limit-name">{email || engineDisplayName(instance)}</span>
                  {row?.plan && <span className="g99-limit-chip">{row.plan}</span>}
                </header>
                {email && <span className="g99-usage-caption g99-limit-email">{engineDisplayName(instance)}</span>}
                {meters.length ? <Meters meters={meters} />
                  : <span className="g99-limit-empty">{reading ? "Reading limits…" : whyNoLimits(instance, row)}</span>}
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
