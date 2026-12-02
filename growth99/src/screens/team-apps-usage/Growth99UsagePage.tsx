// Growth99 customization: the design's full-page Usage screen, over upstream's own usage data (`/api/usage/insights`,
// the same reading Settings → Usage charts) and engine limits. Plain English on purpose (growth99/README.md).
import { useEffect, useMemo, useRef, useState } from "react";

import { BotAvatar } from "@/components/Avatar";
import { PlanUsage } from "@/components/PlanUsage";
import { providersOf, niceTicks } from "@/components/usage/UsageInsights";
import { formatTokens, usdText } from "@/lib/usage";
import { formatCost, localPeriodRange, USAGE_PERIODS, usageExportHref, type UsagePeriod } from "@/lib/usage-trace";
import { useEngineLimits } from "@/lib/limit-resets";
import { api } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { InsightBucket, UsageInsights } from "../../../../shared/usage-insights";
import { closeGrowth99Usage, useGrowth99UsageOpen } from "./usage-page-state";

type Metric = "cost" | "tokens";
/** Upstream's periods, plus everything since the first recorded turn (`/api/growth99/usage/all-time`). */
type Period = UsagePeriod | "allTime";
const PERIODS: readonly Period[] = [...USAGE_PERIODS, "allTime"];
const MONTHLY_AFTER_DAYS = 120;

const PERIOD_LABEL: Record<Period, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  lastMonth: "Last month",
  days30: "Last 30 days",
  days90: "Last 90 days",
  allTime: "All time",
};

const CHART_HEIGHT = 310;

const tokensOf = (value: { input: number; cachedInput: number; output: number }) => value.input + value.cachedInput + value.output;
const share = (part: number, whole: number) => whole > 0 ? part / whole : 0;
const percentText = (value: number) => value > 0 && value < 0.01 ? "Under 1%" : `${Math.round(value * 100)}%`;

function viewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Long ranges read better by month: hundreds of daily bars are too thin to point at. */
function byMonth(data: UsageInsights): UsageInsights {
  if (data.unit !== "day" || data.buckets.length <= MONTHLY_AFTER_DAYS) return data;
  const months = new Map<string, InsightBucket>();
  for (const bucket of data.buckets) {
    const key = bucket.start.slice(0, 7);
    const month = months.get(key);
    if (!month) {
      months.set(key, { ...bucket, start: key, models: { ...bucket.models }, modelCosts: { ...bucket.modelCosts } });
      continue;
    }
    for (const field of ["input", "cachedInput", "output", "reasoning", "turns", "costUsd", "unpriced", "errors", "durationMs", "timedTurns"] as const) month[field] += bucket[field];
  }
  return { ...data, buckets: [...months.values()] };
}

/** The upstream period whose range stands in while "All time" is picked (only for the export link, which it hides). */
const rangePeriod = (period: Period): UsagePeriod => (period === "allTime" ? "days90" : period);

function useInsights(period: Period): { data: UsageInsights | null; failed: boolean } {
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);
  const [state, setState] = useState<{ data: UsageInsights | null; failed: boolean }>({ data: null, failed: false });
  useEffect(() => {
    let current = true;
    const zone = encodeURIComponent(viewerTimeZone());
    const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&tz=${zone}`;
    api<UsageInsights>(period === "allTime" ? `/api/growth99/usage/all-time?tz=${zone}` : `/api/usage/insights?${query}`)
      .then(byMonth)
      .then((data) => { if (current) setState({ data, failed: false }); })
      .catch(() => { if (current) setState((previous) => ({ data: previous.data, failed: true })); });
    return () => { current = false; };
  }, [range.from, range.to, period]);
  return state;
}

function bucketLabel(start: string, long = false): string {
  if (start.length === 7) return new Date(`${start}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
  if (start.length > 10) {
    const hour = Number(start.slice(11, 13));
    return new Date(Date.UTC(2023, 0, 1, hour)).toLocaleTimeString(undefined, { hour: "numeric", timeZone: "UTC" });
  }
  return new Date(`${start}T12:00:00Z`).toLocaleDateString(undefined, long
    ? { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }
    : { month: "short", day: "numeric", timeZone: "UTC" });
}

const bucketValue = (bucket: InsightBucket, metric: Metric) => metric === "cost" ? bucket.costUsd : tokensOf(bucket);
const valueText = (metric: Metric, value: number) => metric === "cost" ? formatCost(value) : formatTokens(value);
const tickText = (metric: Metric, value: number) => metric === "cost" ? (value === 0 ? "$0" : usdText(value, value < 1 ? 2 : 0)) : formatTokens(value);

function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function TotalCard({ data, metric, period }: { data: UsageInsights; metric: Metric; period: Period }) {
  const total = metric === "cost" ? data.totals.costUsd ?? 0 : tokensOf(data.totals);
  const before = metric === "cost" ? data.previous.costUsd ?? 0 : tokensOf(data.previous);
  const change = before > 0 && period !== "allTime" ? (total - before) / before : null;
  const providers = providersOf(data.models, metric);
  const providerTotal = providers.reduce((sum, provider) => sum + (metric === "cost" ? provider.costUsd : provider.tokens), 0);
  const days = period === "today" ? "today" : period === "allTime" ? `since ${new Date(`${data.from}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" })}` : `${data.totals.days} days`;
  return (
    <section className="g99-usage-card g99-usage-total" aria-labelledby="g99-usage-total">
      <span id="g99-usage-total" className="g99-usage-label">{metric === "cost" ? "Total spend" : "Total tokens"}</span>
      <span className="g99-usage-big">{valueText(metric, total)}</span>
      <span className="g99-usage-meta">
        {`${data.totals.turns.toLocaleString()} turns · ${days}`}
        {change !== null && (
          <span className="g99-usage-change" data-direction={change > 0 ? "up" : "down"}>
            <Icon size={14} d={change > 0 ? "M7 17L17 7 M8 7h9v9" : "M7 7l10 10 M17 8v9H8"} />
            {`${Math.abs(Math.round(change * 100))}% vs before`}
          </span>
        )}
      </span>
      {providers.length > 0 && <div className="g99-usage-rule" />}
      {providers.map((provider) => {
        const value = metric === "cost" ? provider.costUsd : provider.tokens;
        const part = share(value, providerTotal);
        return (
          <div key={provider.key} className="g99-usage-provider">
            <div className="g99-usage-provider-head">
              <span aria-hidden="true" className="g99-dot" style={{ background: provider.color }} />
              <span className="g99-usage-provider-name">{provider.label}</span>
              <span className="g99-usage-provider-value">{valueText(metric, value)}</span>
            </div>
            <div aria-hidden="true" className="g99-usage-track">
              <div style={{ width: `${Math.max(part * 100, value > 0 ? 1 : 0)}%`, background: provider.color }} />
            </div>
            <span className="g99-usage-caption">
              {metric === "cost"
                ? `${percentText(part)} of spend · ${formatTokens(provider.tokens)} tokens`
                : `${percentText(part)} of tokens · ${formatCost(provider.costUsd)}`}
            </span>
          </div>
        );
      })}
      {!providers.length && <span className="g99-usage-caption">Nothing ran in this period.</span>}
    </section>
  );
}

function DailyChart({ data, metric }: { data: UsageInsights; metric: Metric }) {
  const buckets = data.buckets;
  const max = Math.max(0, ...buckets.map((bucket) => bucketValue(bucket, metric)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const first = buckets[0]?.start, last = buckets[buckets.length - 1]?.start;
  const middle = buckets[Math.floor(buckets.length / 2)]?.start;
  const step = data.unit === "hour" ? "Hourly" : first?.length === 7 ? "Monthly" : "Daily";
  const title = `${step} ${metric === "cost" ? "spend" : "tokens"}`;
  const span = first && last ? `${bucketLabel(first)} to ${bucketLabel(last)}` : "";
  return (
    <section className="g99-usage-card g99-usage-chart-card" aria-labelledby="g99-usage-daily">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-daily">{title}</h2>
        <span className="g99-usage-caption">{data.unit === "hour" ? bucketLabel(data.from.slice(0, 10), true) : span}</span>
      </div>
      <div className="g99-usage-chart" role="img" aria-label={`Bar chart of ${title.toLowerCase()}${span ? ` from ${span}` : ""}. Highest: ${valueText(metric, max)}.`}>
        <div aria-hidden="true" className="g99-usage-axis" style={{ height: CHART_HEIGHT }}>
          {[...ticks].reverse().map((tick) => <span key={tick}>{tickText(metric, tick)}</span>)}
        </div>
        <div className="g99-usage-plot">
          <div className="g99-usage-bars" style={{ height: CHART_HEIGHT, backgroundSize: `100% ${CHART_HEIGHT / Math.max(ticks.length - 1, 1)}px` }}>
            {buckets.map((bucket, index) => {
              const value = bucketValue(bucket, metric);
              return (
                <div key={bucket.start} title={`${bucketLabel(bucket.start, true)}: ${valueText(metric, value)}`}
                  data-current={index === buckets.length - 1 ? "" : undefined}
                  style={{ height: `${Math.round((value / top) * CHART_HEIGHT)}px` }} />
              );
            })}
          </div>
          <div aria-hidden="true" className="g99-usage-xaxis">
            {first && <span>{bucketLabel(first)}</span>}
            {middle && buckets.length > 2 && <span>{bucketLabel(middle)}</span>}
            {last && <span>{bucketLabel(last)}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

function LimitedBots() {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => state.bots);
  const held = useStoreSelector((state) => state.config?.heldBots);
  const limits = useEngineLimits();
  const blocked = new Set(limits.filter((limit) => limit.blocked).map((limit) => limit.engine));
  const limited = bots.filter((bot) => !bot.hidden && (held?.includes(bot.id) || (bot.modelSelection?.instanceId && blocked.has(bot.modelSelection.instanceId))));
  const open = (botId: string) => {
    closeGrowth99Usage();
    dispatch({ type: "select", id: botId });
  };
  return (
    <section className="g99-usage-card" aria-labelledby="g99-usage-limits">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-limits">Bots that hit a limit</h2>
        <button type="button" className="g99-link" onClick={() => { closeGrowth99Usage(); dispatch({ type: "toggleAppSettings", open: true, section: "ai" }); }}>Open AI settings</button>
      </div>
      <p className="g99-usage-intro">
        {limited.length ? "Their runs stop until the limit resets or you choose another AI for them." : "No bot has hit a usage limit. Bots whose AI reaches its limit show here."}
      </p>
      {limited.length > 0 && (
        <div className="g99-usage-bots">
          {limited.map((bot) => (
            <button key={bot.id} type="button" className="g99-usage-bot" onClick={() => open(bot.id)}>
              <BotAvatar bot={bot} size={34} />
              <span className="g99-usage-bot-text">
                <span className="g99-usage-bot-name">{bot.name}</span>
                <span className="g99-usage-bot-state">{held?.includes(bot.id) ? "Out of credit or usage limit" : "Usage limit reached"}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

interface PoolSettings { enabled: boolean; otherProviders: boolean }

/** Every connected AI account with what is left of its limits (upstream's own reading, the same as Settings → Spending),
 * and the account pool switch. Admins only: a member's request is refused and nothing shows. */
function AiAccounts() {
  const [pool, setPool] = useState<PoolSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void api<PoolSettings>("/api/growth99/account-pool").then(setPool).catch(() => setPool(null));
  }, []);
  if (!pool) return null;
  const save = async (change: Partial<PoolSettings>) => {
    setBusy(true);
    setError(null);
    try {
      setPool(await api<PoolSettings>("/api/growth99/account-pool", { method: "PUT", body: JSON.stringify(change) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="g99-usage-card" aria-labelledby="g99-usage-accounts" data-growth99="ai-accounts">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-accounts">AI accounts</h2>
      </div>
      <p className="g99-usage-intro">What each connected account has left before its limit resets.</p>
      <div className="g99-pool">
        <label className="g99-pool-row">
          <input type="checkbox" checked={pool.enabled} disabled={busy} onChange={(event) => void save({ enabled: event.target.checked })} />
          <span className="g99-pool-text">
            <span className="g99-pool-title">Account pool</span>
            <span className="g99-usage-caption">
              When a bot&apos;s account reaches its limit, the bot carries on with another connected account that still has room
              (after the bot&apos;s own backups) and moves back once the limit resets. Antigravity accounts and pay-per-use API keys
              pool with each other. Several sign-ins to the same Claude, ChatGPT or Grok plan never stand in for each other:
              those providers&apos; terms forbid it and can close the accounts.
            </span>
          </span>
        </label>
        <label className="g99-pool-row">
          <input type="checkbox" checked={pool.otherProviders} disabled={busy || !pool.enabled} onChange={(event) => void save({ otherProviders: event.target.checked })} />
          <span className="g99-pool-text">
            <span className="g99-pool-title">Also use other providers</span>
            <span className="g99-usage-caption">When every account of the bot&apos;s own provider is limited, try other providers&apos; accounts on their default model.</span>
          </span>
        </label>
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
      <PlanUsage />
    </section>
  );
}

function placeName(): string {
  const host = typeof window === "undefined" ? "" : window.location.host;
  return host && window.location.protocol.startsWith("http") ? host : "this server";
}

export function Growth99UsagePage() {
  const [period, setPeriod] = useState<Period>("days30");
  const [metric, setMetric] = useState<Metric>("cost");
  const { data, failed } = useInsights(period);
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector('[role="dialog"]')) closeGrowth99Usage();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="g99-page g99-usage" aria-labelledby="g99-usage-title">
      <div className="g99-page-card">
        <header className="g99-page-header">
          <div className="g99-page-heading">
            <h1 id="g99-usage-title">Usage</h1>
            <p>{`Spending for ${placeName()}`}</p>
          </div>
          <div className="g99-page-actions">
            <label className="g99-select">
              <span className="sr-only">Period</span>
              <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
                {PERIODS.map((option) => <option key={option} value={option}>{PERIOD_LABEL[option]}</option>)}
              </select>
              <Icon size={14} d="M6 9l6 6 6-6" />
            </label>
            <div role="group" aria-label="Measure" className="g99-segmented">
              {(["cost", "tokens"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={metric === value} onClick={() => setMetric(value)}>
                  {value === "cost" ? "Spend" : "Tokens"}
                </button>
              ))}
            </div>
            {period !== "allTime" && (
              <a className="g99-button" href={usageExportHref(range)} download>
                <Icon d="M12 4v11 M7 10l5 5 5-5 M5 20h14" />
                Export CSV
              </a>
            )}
          </div>
        </header>
        <div className="g99-page-body g99-usage-body">
          {failed && !data && <p role="alert" className="g99-usage-intro">Usage could not be loaded. Try again in a moment.</p>}
          {!data && !failed && <p role="status" className="g99-usage-intro">Loading usage…</p>}
          {data && (
            <div className="g99-usage-row">
              <TotalCard data={data} metric={metric} period={period} />
              <DailyChart data={data} metric={metric} />
            </div>
          )}
          <LimitedBots />
          <AiAccounts />
        </div>
      </div>
    </main>
  );
}

/** Mount once: shows the Usage page over the bot list and chat while it is open. Opening another page, a bot or
 * Settings closes it. */
export function Growth99UsageHost() {
  const open = useGrowth99UsageOpen();
  const place = useStoreSelector((state) => `${state.activeView}|${state.selectedId}`);
  const settingsOpen = useStoreSelector((state) => state.appSettingsOpen);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => { if (openRef.current) closeGrowth99Usage(); }, [place]);
  useEffect(() => { if (settingsOpen) closeGrowth99Usage(); }, [settingsOpen]);
  if (!open) return null;
  return <div className="g99-usage-host"><Growth99UsagePage /></div>;
}
