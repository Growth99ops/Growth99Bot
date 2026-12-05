// Growth99 customization: the full-page Usage screen as the design draws it (V6 "Usage and limits"): Spend (the
// period's total and daily bars, headline numbers, spend by bot and by provider), then "Limits left" with a card per
// connected AI, the bots waiting on a limit and upstream's own Spending charts. Built on upstream's usage data
// (`/api/usage/insights`, as Settings → Spending), All time (`/api/growth99/usage/all-time`), department admins'
// scoped insights (`/api/growth99/usage/insights`) and the limits AccountLimits reads. Plain English on purpose
// (growth99/README.md).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";

import { localPeriodRange, USAGE_PERIODS, usageExportHref, type UsagePeriod } from "@/lib/usage-trace";
import { listenLiveFrames } from "@/lib/live-events";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import type { InsightBucket, UsageInsights } from "../../../../shared/usage-insights";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { departmentLabel, useDepartmentAdmin } from "../../me";
import { useLimitReports } from "./AccountLimits";
import { LimitsSection } from "./LimitCards";
import { closeGrowth99Usage, useGrowth99UsageOpen } from "./usage-page-state";
import { changeText, totalOf, type Metric } from "./usage-spend";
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

const LIVE_REFRESH_MS = 4000;
/** Upstream's Spending sections load when the page opens, not with the app. */
const SpendingDetail = lazy(() => import("./SpendingDetail").then((module) => ({ default: module.SpendingDetail })));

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

function jumpTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function SpendHeading({ data, metric, period, setMetric }: { data: UsageInsights | null; metric: Metric; period: Period; setMetric(metric: Metric): void }) {
  const change = data && period !== "allTime" ? changeText(totalOf(data.totals, metric), totalOf(data.previous, metric), data.totals.days, metric) : null;
  return (
    <div id="g99-usage-spend" className="g99-u-section-head">
      <div>
        <h2>Spend</h2>
        <p>{period === "allTime" ? "Every turn since the first one recorded." : change ?? "Nothing to compare with yet."}</p>
      </div>
      <div role="group" aria-label="Measure" className="g99v-seg">
        {(["cost", "tokens"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={metric === value} onClick={() => setMetric(value)}>{value === "cost" ? "Spend" : "Tokens"}</button>
        ))}
      </div>
    </div>
  );
}

export function Growth99UsagePage() {
  const [period, setPeriod] = useState<Period>("days30");
  const [metric, setMetric] = useState<Metric>("cost");
  const [jump, setJump] = useState<"spend" | "limits">("spend");
  const allTime = period === "allTime";
  const { reader, departments } = useReader();
  const admin = reader === "admin";
  const version = useLiveVersion();
  const { data, failed } = useInsights(period, version, reader);
  const range = useMemo(() => localPeriodRange(rangePeriod(period)), [period]);
  const limits = useLimitReports(admin);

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
    : "What your bots have used, and how much of each AI is left.";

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
        <SpendHeading data={data} metric={metric} period={period} setMetric={setMetric} />
        {data ? <>
          <SpendChartCard data={data} metric={metric} allTime={allTime} />
          <KpiStrip data={data} comparable={!allTime} />
          <div className="g99-u-columns">
            <div><SpendByBot data={data} metric={metric} /></div>
            <div><SpendByProvider data={data} metric={metric} /></div>
          </div>
        </> : <p role={failed ? "alert" : "status"} className="g99-u-note">{failed ? "Usage could not be loaded. Try again in a moment." : "Loading usage…"}</p>}
        {admin && <LimitsSection reports={limits} range={allTime ? { from: "2000-01-01", to: range.to } : range} />}
        <WaitingOnLimit />
        {admin && !allTime && (
          <div className="g99-u-section">
            <div className="g99-u-section-head">
              <div>
                <h2>More detail</h2>
                <p>When work happened, tokens by type, cost per turn and spend by person.</p>
              </div>
            </div>
            <Suspense fallback={<p role="status" className="g99-u-note">Loading charts…</p>}><SpendingDetail period={period} metric={metric} version={version} /></Suspense>
          </div>
        )}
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
