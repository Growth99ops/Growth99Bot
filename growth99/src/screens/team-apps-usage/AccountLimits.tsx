// Growth99 customization: the Usage page's AI accounts. One row per provider that has a connected account; opening it
// shows each of its accounts with what is left of every limit window. Limits come from upstream's own reading
// (`/api/plan-usage`, the same as Settings → Spending); an account that provider does not report says why.
import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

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
            <ProviderRow key={group.driverKind} group={group} rows={rows} pooled={poolOn(pool, group.driverKind)} reading={!report && !error}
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

interface ProviderGroup { driverKind: string; label: string; accounts: InstanceInfo[] }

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

export function groupByProvider(accounts: readonly InstanceInfo[]): ProviderGroup[] {
  const groups = new Map<string, ProviderGroup>();
  for (const instance of accounts) {
    const group = groups.get(instance.driverKind) ?? { driverKind: instance.driverKind, label: PROVIDER_LABEL[instance.driverKind] ?? engineDisplayName(instance), accounts: [] };
    group.accounts.push(instance);
    groups.set(instance.driverKind, group);
  }
  return [...groups.values()];
}

function ProviderRow({ group, rows, pooled, reading, using }: {
  group: ProviderGroup;
  rows: ReadonlyMap<string, PlanProvider>;
  pooled: boolean;
  reading: boolean;
  using(instanceId: string): number;
}) {
  const [open, setOpen] = useState(false);
  const tightest = group.accounts.flatMap((instance) => { const row = rows.get(instance.instanceId); return row?.ok ? metersOf(row) : []; })
    .sort((a, b) => b.usedPercent - a.usedPercent)[0];
  const count = `${group.accounts.length} ${group.accounts.length === 1 ? "account" : "accounts"}`;
  const meta = tightest ? `${count} · lowest: ${100 - Math.round(tightest.usedPercent)}% left (${tightest.label})` : count;
  const bodyId = `g99-provider-${group.driverKind}`;
  return (
    <div className="g99-provider" data-open={open ? "" : undefined}>
      <button type="button" className="g99-provider-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((now) => !now)}>
        <ChevronRight size={16} aria-hidden="true" className="g99-provider-chevron" />
        <span className="g99-provider-name">{group.label}</span>
        <span className="g99-provider-meta">{meta}</span>
        {pooled && <span className="g99-limit-chip" data-kind="pool">Pool</span>}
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
                {meters.length ? meters.map((meter) => <MeterRow key={meter.label} meter={meter} />)
                  : <span className="g99-usage-caption">{reading ? "Reading limits…" : whyNoLimits(instance, row)}</span>}
                <span className="g99-usage-caption">{bots ? `${bots} ${bots === 1 ? "bot uses" : "bots use"} it` : "No bot uses it as its model"}</span>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
