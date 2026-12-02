// Growth99 customization: the Usage page's AI accounts, one tile per connected account of every provider, with what is
// left of each limit window. Limits come from upstream's own reading (`/api/plan-usage`, the same as Settings →
// Spending); an account that provider does not report says why instead of disappearing.
import { useCallback, useEffect, useState } from "react";

import { engineDisplayName } from "@/lib/engine-name";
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
  if (row && !row.ok) return row.error ?? "Could not read its limits.";
  if (instance.access === "api" || instance.access === "custom") return "Pay-per-use key: no plan limits.";
  if (instance.snapshot.authenticated === false) return "Signed out. Sign in again in Settings → AI.";
  return "This provider does not report its limits.";
}

function MeterRow({ meter }: { meter: Meter }) {
  const used = Math.min(100, Math.max(0, Math.round(meter.usedPercent)));
  const tone = used >= 90 ? "danger" : used >= 70 ? "warning" : "ok";
  const reset = resetText(meter.resetsAt);
  return (
    <div className="g99-limit-meter" data-tone={tone}>
      <div className="g99-limit-meter-head">
        <span>{meter.label}</span>
        <span>{`${100 - used}% left`}</span>
      </div>
      <div className="g99-usage-track" role="meter" aria-label={`${meter.label} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used}>
        <div style={{ width: `${Math.max(used, used > 0 ? 2 : 0)}%` }} />
      </div>
      {reset && <span className="g99-usage-caption">{reset}</span>}
    </div>
  );
}

export function AccountLimits({ admin }: { admin: boolean }) {
  const instances = useStoreSelector((state) => state.instances);
  const bots = useStoreSelector((state) => state.bots);
  const pool = useAccountPool();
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
  const accounts = instances.filter((instance) => !instance.readOnly && (rows.has(instance.instanceId) || instance.snapshot.state === "available"));
  const anyPooled = accounts.some((instance) => poolOn(pool, instance.driverKind));

  return (
    <section className="g99-usage-card" aria-labelledby="g99-usage-accounts" data-growth99="ai-accounts">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-accounts">AI accounts and limits</h2>
        {admin && <button type="button" className="g99-link" disabled={loading} onClick={() => void load(true)}>{loading ? "Refreshing…" : "Refresh"}</button>}
      </div>
      <p className="g99-usage-intro">
        Every connected account, with what is left before each limit resets. Turn on Pool accounts on a provider in
        Settings → AI to let bots move between its accounts at a limit.
      </p>
      {!admin && <p className="g99-usage-intro">Only admins see each account&apos;s limits.</p>}
      {error && <p role="alert" className="g99-usage-intro text-danger">{error}</p>}
      {admin && (
        <div className="g99-limits-grid">
          {accounts.map((instance) => {
            const row = rows.get(instance.instanceId);
            const meters = row?.ok ? metersOf(row) : [];
            const using = bots.filter((bot) => !bot.hidden && bot.modelSelection?.instanceId === instance.instanceId).length;
            const email = instance.snapshot.account?.email?.trim();
            return (
              <article key={instance.instanceId} className="g99-limit-tile" data-pooled={poolOn(pool, instance.driverKind) ? "" : undefined}>
                <header className="g99-limit-head">
                  <span className="g99-limit-name">{engineDisplayName(instance)}</span>
                  {row?.plan && <span className="g99-limit-chip">{row.plan}</span>}
                  {poolOn(pool, instance.driverKind) && <span className="g99-limit-chip" data-kind="pool">Pool</span>}
                </header>
                {email && <span className="g99-usage-caption g99-limit-email">{email}</span>}
                {meters.length ? meters.map((meter) => <MeterRow key={meter.label} meter={meter} />)
                  : <span className="g99-usage-caption">{report || error ? whyNoLimits(instance, row) : "Reading limits…"}</span>}
                <span className="g99-usage-caption">{using ? `${using} ${using === 1 ? "bot uses" : "bots use"} it` : "No bot uses it as its model"}</span>
              </article>
            );
          })}
          {!accounts.length && <p className="g99-usage-intro">No AI account is connected yet.</p>}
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
