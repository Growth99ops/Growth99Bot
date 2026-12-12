// Growth99 customization: the Usage page's Spend section (design V6 "Usage and limits"): the period's total with its
// daily bars, the strip of headline numbers, spend by bot (with each bot's trend) and spend by provider, all from
// upstream's insights.
import { useState, type CSSProperties } from "react";

import { BotAvatar } from "@/components/Avatar";
import { niceTicks, providersOf } from "@/components/usage/UsageInsights";
import { usageGroupLabel } from "@/components/UsageSection";
import { formatTokens, usdText } from "@/lib/usage";
import { formatCost, formatDuration } from "@/lib/usage-trace";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBot, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useSharedRead } from "../../shared-read";
import type { InsightBucket, UsageInsights } from "../../../../shared/usage-insights";
import { robotColor } from "./Growth99Robot";
import { closeGrowth99Usage } from "./usage-page-state";
import {
  averagePer, axisLabels, bucketValue, busiest, cacheShare, compareText, costPerTurn, leaders, sparkPoints, speedText, squeeze, stepOf, totalOf, turnTime,
  type Metric,
} from "./usage-spend";

const CHART_HEIGHT = 280;
const TOP_BOTS = 5;

export const valueText = (metric: Metric, value: number) => metric === "cost" ? formatCost(value) : formatTokens(value);
const shortValue = (metric: Metric, value: number) => metric === "cost" ? usdText(value, value >= 10 || value === 0 ? 0 : 2) : formatTokens(value);
const tickText = (metric: Metric, value: number) => metric === "cost" ? (value === 0 ? "$0" : usdText(value, value < 1 ? 2 : 0)) : formatTokens(value);

export function bucketLabel(start: string, style: "short" | "long" = "short"): string {
  if (start.length === 7) return new Date(`${start}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
  if (start.length > 10) {
    const hour = Number(start.slice(11, 13));
    return new Date(Date.UTC(2023, 0, 1, hour)).toLocaleTimeString(undefined, { hour: "numeric", timeZone: "UTC" });
  }
  return new Date(`${start}T12:00:00Z`).toLocaleDateString(undefined, style === "long"
    ? { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }
    : { month: "short", day: "numeric", timeZone: "UTC" });
}

const longDay = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: "long", day: "numeric", timeZone: "UTC" });

function spanText(data: UsageInsights, allTime: boolean): string {
  if (allTime) return `since ${new Date(`${data.from.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}`;
  if (data.from.slice(0, 10) === data.to.slice(0, 10)) return longDay(data.from);
  return `${longDay(data.from)} to ${longDay(data.to)}`;
}

function DailyBars({ data, metric }: { data: UsageInsights; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null);
  const buckets = data.buckets;
  const max = Math.max(0, ...buckets.map((bucket) => bucketValue(bucket, metric)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const peak = busiest(buckets, metric);
  const active = hover ?? (peak ? buckets.indexOf(peak) : null);
  const step = stepOf(data);
  const labels = axisLabels(buckets.length);
  const what = metric === "cost" ? "spend" : "tokens";
  const summary = `${step === "hour" ? "Hourly" : step === "month" ? "Monthly" : "Daily"} ${what} from ${bucketLabel(buckets[0]?.start ?? data.from)} to ${bucketLabel(buckets.at(-1)?.start ?? data.to)}.`
    + (peak ? ` The most was ${valueText(metric, bucketValue(peak, metric))} on ${bucketLabel(peak.start, "long")}.` : " Nothing ran.");
  return (
    <div className="g99-u-chart" role="img" aria-label={summary}>
      <div aria-hidden="true" className="g99-u-yaxis" style={{ height: CHART_HEIGHT }}>
        {[...ticks].reverse().map((tick) => <span key={tick}>{tickText(metric, tick)}</span>)}
      </div>
      <div className="g99-u-plot">
        <div className="g99-u-bars" data-dense={buckets.length > 45 ? "" : undefined} onMouseLeave={() => setHover(null)}
          style={{ height: CHART_HEIGHT, backgroundSize: `100% ${CHART_HEIGHT / Math.max(ticks.length - 1, 1)}px` }}>
          {buckets.map((bucket: InsightBucket, index) => {
            const value = bucketValue(bucket, metric);
            const shown = index === active && value > 0;
            return (
              <div key={bucket.start} className="g99-u-bar-slot" style={{ height: `${Math.max(value > 0 ? 2 : 0, Math.round((value / top) * CHART_HEIGHT))}px` }}
                onMouseEnter={() => setHover(index)}>
                {shown && (
                  <div className="g99-u-tip">
                    <div>{bucketLabel(bucket.start, "long")}</div>
                    <div className="g99v-num">{`${valueText(metric, value)}, ${bucket.turns.toLocaleString()} ${bucket.turns === 1 ? "turn" : "turns"}`}</div>
                  </div>
                )}
                <div className="g99-u-bar" data-active={shown ? "" : undefined} style={{ animationDelay: `${Math.min(index * 22, 700)}ms` }} />
              </div>
            );
          })}
        </div>
        <div aria-hidden="true" className="g99-u-xaxis">
          {labels.map((index) => <span key={index}>{bucketLabel(buckets[index]!.start)}</span>)}
        </div>
      </div>
    </div>
  );
}

export function emptyChartText(totals: Pick<UsageInsights["totals"], "turns" | "unpriced">, metric: Metric): string {
  if (!totals.turns) return "No turns in this period. Try a different date range.";
  if (metric === "tokens") return "No tokens recorded for these turns.";
  return totals.unpriced ? "Some turns have no price. Switch to Tokens to see usage." : "No spend recorded for these turns.";
}

export function SpendChartCard({ data, metric, allTime }: { data: UsageInsights; metric: Metric; allTime: boolean }) {
  const step = stepOf(data);
  const peak = busiest(data.buckets, metric);
  const unit = step === "hour" ? "hour" : step === "month" ? "month" : "day";
  return (
    <section className="g99v-card g99-u-spend" aria-label={metric === "cost" ? "Spend over the period" : "Tokens over the period"}>
      <div className="g99-u-spend-top">
        <div>
          <div className="g99-u-label">{`${metric === "cost" ? "Spent" : "Tokens"}, ${spanText(data, allTime)}`}</div>
          <div className="g99-u-total g99v-num">{valueText(metric, totalOf(data.totals, metric))}</div>
        </div>
        <dl className="g99-u-facts">
          <div><dt>Turns</dt><dd className="g99v-num">{data.totals.turns.toLocaleString()}</dd></div>
          <div><dt>{`Average ${unit === "hour" ? "an" : "a"} ${unit}`}</dt><dd className="g99v-num">{valueText(metric, averagePer(data, metric))}</dd></div>
          <div><dt>{`Busiest ${unit}`}</dt><dd className="g99v-num">{peak ? `${shortValue(metric, bucketValue(peak, metric))}, ${bucketLabel(peak.start)}` : "None yet"}</dd></div>
        </dl>
      </div>
      {peak ? <DailyBars data={data} metric={metric} /> : (
        <p className="g99-u-no-bars" role="status">{emptyChartText(data.totals, metric)}</p>
      )}
    </section>
  );
}

export function KpiStrip({ data, comparable }: { data: UsageInsights; comparable: boolean }) {
  const { totals, previous } = data;
  const before = comparable ? previous : null;
  const perTurn = costPerTurn(totals);
  const speed = turnTime(totals);
  const cached = cacheShare(totals);
  const cells = [
    { label: "Cost per turn", value: formatCost(perTurn), note: compareText(perTurn, before ? costPerTurn(before) : null, (value) => formatCost(value)) ?? (totals.unpriced ? `${totals.unpriced.toLocaleString()} turns have no price` : "") },
    { label: "Tool calls", value: totals.tools.toLocaleString(), note: totals.errors ? `${totals.errors.toLocaleString()} failed` : "None failed" },
    { label: "Saved by caching", value: `${formatTokens(totals.cachedInput)} tokens`, note: cached === null ? "Nothing read yet" : `${Math.round(cached * 100)}% of input reused` },
    { label: "Average turn", value: speed === null ? "—" : formatDuration(speed), note: speedText(speed, before ? turnTime(before) : null) ?? "" },
  ];
  return (
    <section className="g99-u-kpis" aria-label="Headline numbers">
      {cells.map((cell) => (
        <div key={cell.label} className="g99-u-kpi">
          <div className="g99-u-kpi-label">{cell.label}</div>
          <div className="g99-u-kpi-value g99v-num">{cell.value}</div>
          <div className="g99-u-kpi-note">{cell.note || " "}</div>
        </div>
      ))}
    </section>
  );
}

/** Upstream's insights key each bot entry `bot:<id>`. */
export const botIdOf = (key: string) => (key.startsWith("bot:") ? key.slice(4) : key);

interface TrendAnswer { bots: Record<string, Array<{ start: string; costUsd: number; tokens: number }>> }

function Trend({ values }: { values: readonly number[] | undefined }) {
  if (!values || values.length < 2) return <span aria-hidden="true" />;
  const line = sparkPoints(squeeze(values), 64, 22);
  return (
    <svg aria-hidden="true" viewBox="0 0 64 22" width="64" height="22" className="g99-u-trend">
      <polygon points={`0,22 ${line} 64,22`} />
      <polyline points={line} />
    </svg>
  );
}

/** The trend's read: each top bot's spend per day of the period, from the scoped insights route. */
export function trendPath(range: { from: string; to: string } | null, ids: readonly string[], zone: string): string | null {
  if (!range || !ids.length) return null;
  return `/api/growth99/usage/insights?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&tz=${encodeURIComponent(zone)}&bots=${ids.map(encodeURIComponent).join(",")}`;
}

export function SpendByBot({ data, metric, range, zone, version }: {
  data: UsageInsights;
  metric: Metric;
  range: { from: string; to: string } | null;
  zone: string;
  version: number;
}) {
  const [all, setAll] = useState(false);
  const dispatch = useStoreDispatch();
  const showThreads = useShowThreads();
  const bots = useStoreSelector((state) => state.bots);
  const { top, others, restValue, total } = leaders(data.bots, metric, all ? Number.MAX_SAFE_INTEGER : TOP_BOTS);
  const trends = useSharedRead<TrendAnswer>(trendPath(range, top.map((entry) => botIdOf(entry.key)), zone), { version }).value?.bots;
  const entries = new Map(data.bots.map((entry) => [entry.key, entry]));
  const max = top[0]?.value ?? 0;
  const spentWord = metric === "cost" ? "spent" : "used";
  const subtitle = !total ? "No bot ran in this period"
    : total > TOP_BOTS && !all ? `Top ${TOP_BOTS} of ${total}. The other ${others} ${spentWord} ${valueText(metric, restValue)} together.`
    : `${total} ${total === 1 ? "bot" : "bots"}`;
  const open = (bot: Bot) => { closeGrowth99Usage(); openBot(dispatch, bot, showThreads); dispatch({ type: "toggleSettings", open: true }); };
  return (
    <section className="g99v-card" aria-labelledby="g99-u-bots-title">
      <div className="g99v-card-head">
        <div>
          <h2 id="g99-u-bots-title">{metric === "cost" ? "Spend by bot" : "Tokens by bot"}</h2>
          <p>{subtitle}</p>
        </div>
        {total > TOP_BOTS && <button type="button" className="g99v-link" aria-expanded={all} onClick={() => setAll((now) => !now)}>{all ? "Show top 5" : `See all ${total}`}</button>}
      </div>
      {top.length > 0 && (
        <div className="g99-u-bot-table" role="table" aria-label={metric === "cost" ? "Spend by bot" : "Tokens by bot"}>
          <div className="g99-u-bot-row" role="row" data-head="">
            <span role="columnheader">Bot</span>
            <span role="columnheader">Turns</span>
            <span role="columnheader">Per turn</span>
            <span role="columnheader">Trend</span>
            <span role="columnheader" aria-label="Share" />
            <span role="columnheader">{metric === "cost" ? "Spend" : "Tokens"}</span>
          </div>
          {top.map((entry) => {
            const bot = bots.find((candidate) => candidate.id === botIdOf(entry.key));
            const turns = entries.get(entry.key)?.turns ?? 0;
            const series = trends?.[botIdOf(entry.key)]?.map((point) => metric === "cost" ? point.costUsd : point.tokens);
            const cells = (
              <>
                <span role="cell" className="g99-u-bot-name">
                  <span aria-hidden="true" className="g99-u-bot-face" style={{ "--g99-id": bot ? robotColor(bot.color, bot.mascotBodyColor) : "#89928F" } as CSSProperties}>
                    {bot && <BotAvatar bot={bot} size={bot.avatarUrl ? 28 : 20} animated={false} label="" />}
                  </span>
                  <span dir="auto">{bot?.name ?? usageGroupLabel("bot", entry)}</span>
                </span>
                <span role="cell" className="g99v-num">{turns.toLocaleString()}</span>
                <span role="cell" className="g99v-num">{turns ? (metric === "cost" ? formatCost(entry.value / turns) : formatTokens(entry.value / turns)) : "—"}</span>
                <span role="cell"><Trend values={series} /></span>
                <span role="cell" aria-hidden="true" className="g99-u-leader-track"><span style={{ width: `${max > 0 ? Math.max(2, (entry.value / max) * 100) : 0}%` }} /></span>
                <span role="cell" className="g99v-num">{valueText(metric, entry.value)}</span>
              </>
            );
            return bot
              ? <button key={entry.key} type="button" role="row" className="g99-u-bot-row" onClick={() => open(bot)} aria-label={`${bot.name}: ${valueText(metric, entry.value)}. Open its profile`}>{cells}</button>
              : <div key={entry.key} role="row" className="g99-u-bot-row">{cells}</div>;
          })}
        </div>
      )}
    </section>
  );
}

export function SpendByProvider({ data, metric }: { data: UsageInsights; metric: Metric }) {
  const providers = providersOf(data.models, metric);
  const total = totalOf(data.totals, metric);
  const sizeOf = (provider: (typeof providers)[number]) => metric === "cost" ? provider.costUsd : provider.tokens;
  const shown = providers.filter((provider) => sizeOf(provider) > 0);
  return (
    <section className="g99v-card" aria-labelledby="g99-u-providers-title">
      <div className="g99v-card-head">
        <div>
          <h2 id="g99-u-providers-title">{metric === "cost" ? "Spend by provider" : "Tokens by provider"}</h2>
          <p>{`Share of ${valueText(metric, total)}`}</p>
        </div>
      </div>
      {shown.length > 0 && (
        <div aria-hidden="true" className="g99-u-share">
          {shown.map((provider) => <span key={provider.key} style={{ flex: `${sizeOf(provider)} 1 0`, background: provider.color }} />)}
        </div>
      )}
      {providers.map((provider) => {
        const onPlan = provider.planCostUsd > 0 && provider.billedCostUsd <= 0;
        return (
          <div key={provider.key} className="g99-u-provider">
            <span aria-hidden="true" className="g99-u-provider-dot" style={{ background: provider.color }} />
            <span className="g99-u-provider-name">{provider.label}</span>
            <span className="g99-u-provider-meta">
              {provider.turns === 0 ? "Not used" : metric === "cost"
                ? `${onPlan ? "On plan, " : ""}${formatTokens(provider.tokens)} tokens`
                : formatCost(provider.costUsd)}
            </span>
            <span className="g99-u-provider-value g99v-num">{valueText(metric, sizeOf(provider))}</span>
          </div>
        );
      })}
      {!providers.length && <div className="g99-u-note">Nothing ran in this period.</div>}
    </section>
  );
}

