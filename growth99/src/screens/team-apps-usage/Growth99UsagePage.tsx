// Growth99 customization: the design's full-page Usage screen, over upstream's own usage data (`/api/usage/insights`,
// the same reading Settings → Usage charts) and engine limits. Plain English on purpose (growth99/README.md).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { BotAvatar } from "@/components/Avatar";
import { providersOf, niceTicks } from "@/components/usage/UsageInsights";
import { formatTokens, usdText } from "@/lib/usage";
import { formatCost, formatDuration, localPeriodRange, USAGE_PERIODS, usageExportHref, type UsagePeriod } from "@/lib/usage-trace";
import { useEngineLimits } from "@/lib/limit-resets";
import { listenLiveFrames } from "@/lib/live-events";
import { api } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { InsightBucket, InsightTotals, UsageInsights } from "../../../../shared/usage-insights";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { departmentLabel, useDepartmentAdmin } from "../../me";
import { AccountLimits } from "./AccountLimits";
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
const LIVE_REFRESH_MS = 4000;
/** Upstream's Spending sections load when the page opens, not with the app. */
const SpendingDetail = lazy(() => import("./SpendingDetail").then((module) => ({ default: module.SpendingDetail })));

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

function useLiveVersion(): number {
  const [version, setVersion] = useState(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const stop = listenLiveFrames({
      onFrame: (frame) => {
        if (frame.kind !== "runtime" || pending.current) return;
        const type = (frame.event as { type?: string } | undefined)?.type;
        if (type !== "turn.started" && type !== "turn.completed") return;
        pending.current = setTimeout(() => { pending.current = null; setVersion((value) => value + 1); }, LIVE_REFRESH_MS);
      },
      onMissedFrames: () => setVersion((value) => value + 1),
    });
    return () => {
      stop();
      if (pending.current) clearTimeout(pending.current);
      pending.current = null;
    };
  }, []);
  return version;
}

/** `admin`: the whole server, through upstream's insights. `department`: a department admin's departments only. */
type Reader = "admin" | "department" | "none" | "unknown";

function useReader(): { reader: Reader; departments: readonly string[] } {
  const ownerOrAdmin = useOwnerOrAdmin();
  const departments = useDepartmentAdmin();
  if (ownerOrAdmin === true) return { reader: "admin", departments: [] };
  if (departments?.length) return { reader: "department", departments };
  return { reader: ownerOrAdmin === null || departments === null ? "unknown" : "none", departments: [] };
}

export function insightsPath(period: Period, reader: Reader, range: { from: string; to: string }, zone: string): string | null {
  if (reader !== "admin" && reader !== "department") return null;
  const tz = encodeURIComponent(zone);
  if (period === "allTime") return `/api/growth99/usage/all-time?tz=${tz}`;
  const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&tz=${tz}`;
  return reader === "admin" ? `/api/usage/insights?${query}` : `/api/growth99/usage/insights?${query}`;
}

function useInsights(period: Period, version: number, reader: Reader): { data: UsageInsights | null; failed: boolean } {
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);
  const [state, setState] = useState<{ data: UsageInsights | null; of: string | null; failedFor: string | null }>({ data: null, of: null, failedFor: null });
  const key = `${reader}|${period}`;
  useEffect(() => {
    const path = insightsPath(period, reader, range, viewerTimeZone());
    if (!path) return;
    let current = true;
    api<UsageInsights>(path)
      .then(byMonth)
      .then((data) => { if (current) setState({ data, of: key, failedFor: null }); })
      .catch(() => { if (current) setState((previous) => ({ ...previous, failedFor: key })); });
    return () => { current = false; };
  }, [range, period, version, reader, key]);
  return { data: state.of === key ? state.data : null, failed: state.failedFor === key };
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

type Tone = "neutral" | "lower-is-better" | "higher-is-better";

interface Kpi {
  label: string;
  value: string;
  now: number | null;
  before: number | null;
  tone: Tone;
  note?: string;
  spark: number[];
}

const cacheRate = (value: Pick<InsightTotals, "input" | "cachedInput">) =>
  value.input + value.cachedInput > 0 ? value.cachedInput / (value.input + value.cachedInput) : null;
const costPerTurn = (value: { costUsd: number | null; turns: number; unpriced: number }) => {
  const priced = value.turns - value.unpriced;
  return priced > 0 && value.costUsd !== null ? value.costUsd / priced : null;
};
const turnTime = (value: { durationMs: number; timedTurns: number }) => value.timedTurns ? value.durationMs / value.timedTurns : null;

function periodText(data: UsageInsights, period: Period): string {
  const day = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  if (period === "allTime") return `All time · since ${new Date(`${data.from}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" })}`;
  if (period === "today" || data.from.slice(0, 10) === data.to.slice(0, 10)) return `${PERIOD_LABEL[period]} · ${day(data.from)}`;
  return `${PERIOD_LABEL[period]} · ${day(data.from)} to ${day(data.to)}`;
}

function kpisOf(data: UsageInsights, metric: Metric): Kpi[] {
  const { totals, previous, buckets } = data;
  const spend = metric === "cost";
  const total = spend ? totals.costUsd ?? 0 : tokensOf(totals);
  return [
    {
      label: spend ? "Total spend" : "Total tokens",
      value: spend ? formatCost(totals.costUsd) : formatTokens(total),
      now: total,
      before: spend ? previous.costUsd ?? 0 : tokensOf(previous),
      tone: "lower-is-better",
      note: spend ? `${formatTokens(tokensOf(totals))} tokens` : `${formatCost(totals.costUsd)} spent`,
      spark: buckets.map((bucket) => bucketValue(bucket, metric)),
    },
    {
      label: "Turns",
      value: totals.turns.toLocaleString(),
      now: totals.turns,
      before: previous.turns,
      tone: "neutral",
      note: `${totals.activeDays} of ${totals.days} days active`,
      spark: buckets.map((bucket) => bucket.turns),
    },
    {
      label: "Cost per reply",
      value: formatCost(costPerTurn(totals)),
      now: costPerTurn(totals),
      before: costPerTurn(previous),
      tone: "lower-is-better",
      note: totals.unpriced ? `${totals.unpriced} replies have no price` : undefined,
      spark: buckets.map((bucket) => costPerTurn(bucket) ?? 0),
    },
    {
      label: "Cache hit rate",
      value: cacheRate(totals) === null ? "—" : percentText(cacheRate(totals)!),
      now: cacheRate(totals),
      before: cacheRate(previous),
      tone: "higher-is-better",
      note: "Input read from the cache",
      spark: buckets.map((bucket) => cacheRate(bucket) ?? 0),
    },
    {
      label: "Average reply time",
      value: turnTime(totals) === null ? "—" : formatDuration(turnTime(totals)!),
      now: turnTime(totals),
      before: turnTime(previous),
      tone: "lower-is-better",
      spark: buckets.map((bucket) => turnTime(bucket) ?? 0),
    },
  ];
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(0, ...values);
  if (values.length < 2 || max <= 0) return <span aria-hidden="true" className="g99-kpi-spark" />;
  const points = values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(2)},${(26 - (value / max) * 22).toFixed(2)}`);
  return (
    <svg aria-hidden="true" className="g99-kpi-spark" viewBox="0 0 100 28" preserveAspectRatio="none">
      <path d={`M0,28L${points.join("L")}L100,28Z`} className="g99-kpi-spark-area" />
      <path d={`M${points.join("L")}`} className="g99-kpi-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Change({ kpi, comparable }: { kpi: Kpi; comparable: boolean }) {
  const { now, before } = kpi;
  if (!comparable || now === null || before === null || !(before > 0)) return <span className="g99-kpi-note">{kpi.note ?? "Nothing to compare with"}</span>;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return <span className="g99-kpi-change" data-tone="flat">Same as before</span>;
  const good = kpi.tone === "neutral" ? "flat" : (change < 0) === (kpi.tone === "lower-is-better") ? "good" : "bad";
  return (
    <span className="g99-kpi-change" data-tone={good} title="Compared with the same number of days just before">
      <Icon size={13} d={change > 0 ? "M7 17L17 7 M8 7h9v9" : "M7 7l10 10 M17 8v9H8"} />
      {`${percentText(Math.abs(change))} vs before`}
    </span>
  );
}

/** Plain words for Simple mode: spend, replies and cost per reply only; tokens, cache and tool counts stay Advanced's. */
const PLAIN_LABEL: Record<string, string> = { "Total spend": "Total spend", Turns: "Bot replies", "Cost per reply": "Cost per reply" };

function plainKpi(kpi: Kpi): Kpi | null {
  const label = PLAIN_LABEL[kpi.label];
  if (!label) return null;
  const note = kpi.label === "Turns" ? kpi.note : kpi.label === "Cost per reply" && kpi.note ? "Some replies have no price" : undefined;
  return { ...kpi, label, note };
}

function KpiStrip({ data, metric, period, failed, plain, onRetry }: { data: UsageInsights | null; metric: Metric; period: Period; failed: boolean; plain: boolean; onRetry(): void }) {
  if (!data) {
    return (
      <section className="g99-kpis" aria-label="Headline numbers" aria-busy={!failed}>
        <p role={failed ? "alert" : "status"} className="g99-usage-intro g99-kpis-wait">{failed ? "Usage could not be loaded." : "Loading usage…"}</p>
        {failed && <button type="button" className="g99-button" onClick={onRetry}>Try again</button>}
      </section>
    );
  }
  const comparable = period !== "allTime";
  const { totals } = data;
  return (
    <section className="g99-kpis" aria-labelledby="g99-kpis-title">
      <div className="g99-kpis-head">
        <h2 id="g99-kpis-title">{periodText(data, period)}</h2>
        {!plain && <dl className="g99-kpis-facts">
          <div><dt>Tool calls</dt><dd>{totals.tools.toLocaleString()}</dd></div>
          <div><dt>Errors</dt><dd data-danger={totals.errors > 0 ? "" : undefined}>{totals.errors.toLocaleString()}</dd></div>
          <div><dt>Reasoning tokens</dt><dd>{formatTokens(totals.reasoning)}</dd></div>
        </dl>}
      </div>
      <dl className="g99-kpis-grid">
        {kpisOf(data, metric).flatMap((kpi) => (plain ? plainKpi(kpi) ?? [] : [kpi])).map((kpi, index) => (
          <div key={kpi.label} className="g99-kpi" data-lead={index === 0 ? "" : undefined}>
            <dt>{kpi.label}</dt>
            <dd>
              <span className="g99-kpi-value">{kpi.value}</span>
              <Change kpi={kpi} comparable={comparable} />
              <Sparkline values={kpi.spark} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ProvidersCard({ data, metric, plain = false }: { data: UsageInsights; metric: Metric; plain?: boolean }) {
  const providers = providersOf(data.models, metric);
  const providerTotal = providers.reduce((sum, provider) => sum + (metric === "cost" ? provider.costUsd : provider.tokens), 0);
  return (
    <section className="g99-usage-card g99-usage-total" aria-labelledby="g99-usage-total">
      <div className="g99-usage-card-head">
        <h2 id="g99-usage-total">{metric === "cost" ? "Spend by AI" : "Tokens by AI"}</h2>
      </div>
      {metric === "cost" && data.totals.costUsd !== null && Math.abs(providerTotal - data.totals.costUsd) >= 0.005 && (
        <span className="g99-usage-caption">Provider subtotal: {formatCost(providerTotal)} of the {formatCost(data.totals.costUsd)} total (some replies have no price).</span>
      )}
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
              {plain ? `${percentText(part)} of spend` : metric === "cost"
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
        {limited.length ? "They stop working until the limit resets or you choose another AI for them." : "No bot has hit a usage limit. Bots whose AI reaches its limit show here."}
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

function placeName(): string {
  const host = typeof window === "undefined" ? "" : window.location.host;
  return host && window.location.protocol.startsWith("http") ? host : "this server";
}

/** `embedded`: drawn inside Settings → Usage, which has its own title and closes on Escape itself. */
export function Growth99UsagePage({ embedded = false, plain = false }: { embedded?: boolean; plain?: boolean } = {}) {
  const [period, setPeriod] = useState<Period>("days30");
  const [chosenMetric, setMetric] = useState<Metric>("cost");
  const metric: Metric = plain ? "cost" : chosenMetric;
  const allTime = period === "allTime";
  const { reader, departments } = useReader();
  const admin = reader === "admin";
  const live = useLiveVersion();
  const [retries, setRetries] = useState(0);
  const version = live + retries;
  const { data, failed: insightsFailed } = useInsights(period, version, reader);
  const unknownTooLong = useStillUnknown(reader === "unknown", retries);
  const failed = insightsFailed || unknownTooLong;
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);

  useEffect(() => {
    if (embedded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector('[role="dialog"]')) closeGrowth99Usage();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [embedded]);

  const Root = embedded ? "section" : "main";
  return (
    <Root className={embedded ? "g99-page g99-usage g99-usage-embedded" : "g99-page g99-usage"} aria-labelledby="g99-usage-title">
      <div className="g99-page-card">
        <header className="g99-page-header">
          <div className="g99-page-heading">
            {embedded ? <h3 id="g99-usage-title">What your bots cost</h3> : <h1 id="g99-usage-title">Usage</h1>}
            <p>{reader === "department" ? `Spending for ${departments.map(departmentLabel).join(", ")}` : `Spending for ${placeName()}`}</p>
          </div>
          {(admin || reader === "department") && <div className="g99-page-actions">
            <label className="g99-select">
              <span className="sr-only">Period</span>
              <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
                {PERIODS.map((option) => <option key={option} value={option}>{PERIOD_LABEL[option]}</option>)}
              </select>
              <Icon size={14} d="M6 9l6 6 6-6" />
            </label>
            {!plain && <div role="group" aria-label="Measure" className="g99-segmented">
              {(["cost", "tokens"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={metric === value} onClick={() => setMetric(value)}>
                  {value === "cost" ? "Spend" : "Tokens"}
                </button>
              ))}
            </div>}
            {admin && period !== "allTime" && (
              <a className="g99-button" href={usageExportHref(range)} download>
                <Icon d="M12 4v11 M7 10l5 5 5-5 M5 20h14" />
                Export CSV
              </a>
            )}
          </div>}
        </header>
        <div className="g99-page-body g99-usage-body">
          {reader === "none" ? <p className="g99-usage-intro">Usage is for admins and department admins.</p> : <>
            <KpiStrip data={data} metric={metric} period={period} failed={failed} plain={plain} onRetry={() => setRetries((value) => value + 1)} />
            {allTime || !admin || plain ? data && (
              <div className="g99-usage-row">
                <DailyChart data={data} metric={metric} />
                <ProvidersCard data={data} metric={metric} plain={plain} />
              </div>
            ) : <Suspense fallback={<p role="status" className="g99-usage-intro">Loading charts…</p>}><SpendingDetail period={period} metric={metric} version={version} /></Suspense>}
            {admin && !plain && <AccountLimits admin range={allTime ? { from: "2000-01-01", to: range.to } : range} />}
            {reader !== "unknown" && <LimitedBots />}
          </>}
        </div>
      </div>
    </Root>
  );
}

const UNKNOWN_LIMIT_MS = 10_000;

/** True once who is reading has stayed unknown too long (the server never said), so the page offers a retry instead of
 * loading for ever. */
function useStillUnknown(unknown: boolean, attempt: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!unknown) return;
    const timer = setTimeout(() => setLate(true), UNKNOWN_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [unknown, attempt]);
  return late;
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
