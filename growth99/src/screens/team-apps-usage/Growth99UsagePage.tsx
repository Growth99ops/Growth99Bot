// Growth99 customization: the full-page Usage screen as the design draws it (V6 "Usage and limits"): the headline
// strip, Spend (the period's total and daily bars, headline numbers, spend by bot and by provider, when work happens and
// tokens by type), then "Limits left" with a card per connected AI, the bots waiting on a limit and the monthly
// budget. Built on upstream's usage data
// (`/api/usage/insights`, as Settings → Spending), All time (`/api/growth99/usage/all-time`), department admins'
// scoped insights (`/api/growth99/usage/insights`) and the limits AccountLimits reads. Plain English on purpose
// (growth99/README.md).
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";

import { localPeriodRange, USAGE_PERIODS, usageExportHref, type UsagePeriod } from "@/lib/usage-trace";
import { listenLiveFrames } from "@/lib/live-events";
import { useStoreSelector } from "@/state/store-select";
import type { InsightBucket, UsageInsights } from "../../../../shared/usage-insights";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { departmentLabel, useDepartmentAdmin } from "../../me";
import { useLimitReports } from "./AccountLimits";
import { LimitsSection, useProviderSummaries } from "./LimitCards";
import { closeGrowth99Usage, useGrowth99UsageOpen } from "./usage-page-state";
import { useSharedRead } from "../../shared-read";
import { changeText, totalOf, type Metric } from "./usage-spend";
import { AlertsAndBudget, TokensByType, UsageTopStrip, useBudget, useBudgetEntitled, WhenWorkHappens } from "./UsageExtras";
import { KpiStrip, SpendByBot, SpendByProvider, SpendChartCard } from "./UsageSpend";
import { TemplatesExtras } from "../templates/TemplatesExtras";
import { WaitingOnLimit } from "./WaitingOnLimit";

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

/** How long after a turn starts or ends the period is read again. Long periods barely move with one turn, and each
 * read makes the server walk every turn of the period; a period that has ended never changes. */
const LIVE_REFRESH_MS: Record<Period, number | null> = {
  today: 5_000,
  week: 10_000,
  month: 15_000,
  lastMonth: null,
  days30: 15_000,
  days90: 30_000,
  allTime: 60_000,
};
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

/** Bumps a while after turns start or end, at most once per `delayMs`; a hidden page waits until it shows again. */
export function useLiveVersion(delayMs: number | null): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (delayMs === null) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let missed = false;
    const bump = () => {
      timer = null;
      if (document.hidden) { missed = true; return; }
      setVersion((value) => value + 1);
    };
    const soon = () => { if (!timer) timer = setTimeout(bump, delayMs); };
    const onVisible = () => {
      if (document.hidden || !missed) return;
      missed = false;
      setVersion((value) => value + 1);
    };
    const stop = listenLiveFrames({
      onFrame: (frame) => {
        if (frame.kind !== "runtime") return;
        const type = (frame.event as { type?: string } | undefined)?.type;
        if (type === "turn.started" || type === "turn.completed") soon();
      },
      onMissedFrames: soon,
    });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
      if (timer) clearTimeout(timer);
    };
  }, [delayMs]);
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

/** The period's insights: the last answer at once (the nav reads the same 30 days), and while another period loads, the
 * one shown before it, marked `stale`. */
function useInsights(period: Period, version: number, reader: Reader): { data: UsageInsights | null; stale: boolean; failed: boolean } {
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);
  const path = insightsPath(period, reader, range, viewerTimeZone());
  const read = useSharedRead<UsageInsights>(path, { version });
  const data = useMemo(() => (read.value ? byMonth(read.value) : null), [read.value]);
  const [shown, setShown] = useState<{ data: UsageInsights; reader: Reader } | null>(null);
  useEffect(() => { if (data) setShown({ data, reader }); }, [data, reader]);
  const before = shown?.reader === reader ? shown.data : null;
  return { data: data ?? before, stale: !data && before !== null, failed: !data && read.error !== null };
}

function jumpTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function SpendHeading({ metric, setMetric }: { metric: Metric; setMetric(metric: Metric): void }) {
  return (
    <div id="g99-usage-spend" className="g99-u-section-head">
      <div><h2>Spend</h2></div>
      <div role="group" aria-label="Measure" className="g99v-seg">
        {(["cost", "tokens"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={metric === value} onClick={() => setMetric(value)}>{value === "cost" ? "Spend" : "Tokens"}</button>
        ))}
      </div>
    </div>
  );
}

function spendNote(data: UsageInsights | null, period: Period): string {
  if (period === "allTime") return "Every turn since the first one recorded.";
  const change = data ? changeText(totalOf(data.totals, "cost"), totalOf(data.previous, "cost"), data.totals.days, "cost") : null;
  return change?.replace(/\.$/u, "") ?? "Nothing to compare with yet";
}

export function Growth99UsagePage() {
  const [period, setPeriod] = useState<Period>("days30");
  const [metric, setMetric] = useState<Metric>("cost");
  const [jump, setJump] = useState<"spend" | "limits">("spend");
  const allTime = period === "allTime";
  const { reader, departments } = useReader();
  const admin = reader === "admin";
  const version = useLiveVersion(LIVE_REFRESH_MS[period]);
  const { data, stale, failed } = useInsights(period, version, reader);
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);
  const limits = useLimitReports(admin);
  const summaries = useProviderSummaries(limits);
  const budget = useBudget(admin, version);
  const budgets = useBudgetEntitled();
  const zone = viewerTimeZone();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector('[role="dialog"]')) closeGrowth99Usage();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (where: "spend" | "limits") => { setJump(where); jumpTo(where === "spend" ? "g99-usage-spend" : "g99-usage-limits"); };
  const subtitle = reader === "department"
    ? `What the bots in ${departments.map(departmentLabel).join(", ")} have used.`
    : "Usage is for this organization. AI account limits and the server budget are shared.";

  return (
    <main className="g99-u-page" aria-labelledby="g99-usage-title">
      <header className="g99-u-head">
        <div className="g99-u-head-text">
          <h1 id="g99-usage-title">Usage</h1>
          <p>{subtitle}</p>
        </div>
        {(admin || reader === "department") && (
          <div className="g99-u-head-actions">
            {admin && (
              <div role="group" aria-label="Jump to" className="g99v-seg">
                <a href="#g99-usage-spend" aria-current={jump === "spend"} onClick={(event) => { event.preventDefault(); go("spend"); }}>Spend</a>
                <a href="#g99-usage-limits" aria-current={jump === "limits"} onClick={(event) => { event.preventDefault(); go("limits"); }}>Limits</a>
              </div>
            )}
            <label className="g99-u-period">
              <span className="sr-only">Period</span>
              <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
                {PERIODS.map((option) => <option key={option} value={option}>{PERIOD_LABEL[option]}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            {admin && !allTime && (
              <a className="g99v-btn" href={usageExportHref(range)} download>
                <Download size={16} aria-hidden="true" />
                Export CSV
              </a>
            )}
          </div>
        )}
      </header>
      {reader === "none" ? <p className="g99-u-note">Usage is for admins and department admins.</p> : reader === "unknown" ? null : <>
        {data && (
          <UsageTopStrip label={PERIOD_LABEL[period]} spent={totalOf(data.totals, "cost")} change={spendNote(data, period)} budget={budget}
            limits={admin && (limits.plan.value || limits.antigravity.value) ? summaries : null} onJump={go} />
        )}
        <SpendHeading metric={metric} setMetric={setMetric} />
        {data ? <div className="g99-u-spend-body" aria-busy={stale} data-stale={stale ? "" : undefined}>
          <SpendChartCard data={data} metric={metric} allTime={allTime} />
          <KpiStrip data={data} comparable={!allTime} />
          <div className="g99-u-columns">
            <div><SpendByBot data={data} metric={metric} range={allTime ? null : range} zone={zone} version={version} /></div>
            <div><SpendByProvider data={data} metric={metric} /></div>
          </div>
          <div className="g99-u-columns">
            <div><WhenWorkHappens data={data} /></div>
            <div><TokensByType data={data} /></div>
          </div>
        </div> : <p role={failed ? "alert" : "status"} className="g99-u-note">{failed ? "Usage could not be loaded. Try again in a moment." : "Loading usage…"}</p>}
        {admin && <LimitsSection reports={limits} range={allTime ? { from: "2000-01-01", to: range.to } : range} version={version} />}
        <WaitingOnLimit />
        {admin && budgets && <AlertsAndBudget budget={budget} />}
      </>}
    </main>
  );
}

/** Mount once: shows the Usage page over the bot list and chat while it is open, and adds the Templates page's
 * "Describe a bot" whenever Templates is open. Opening another page, a bot or Settings closes Usage. */
export function Growth99UsageHost() {
  const open = useGrowth99UsageOpen();
  const place = useStoreSelector((state) => `${state.activeView}|${state.selectedId}`);
  const settingsOpen = useStoreSelector((state) => state.appSettingsOpen);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => { if (openRef.current) closeGrowth99Usage(); }, [place]);
  useEffect(() => { if (settingsOpen) closeGrowth99Usage(); }, [settingsOpen]);
  return (
    <>
      <TemplatesExtras />
      {open && <div className="g99-usage-host"><Growth99UsagePage /></div>}
    </>
  );
}
