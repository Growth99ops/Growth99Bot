// Growth99 customization: the numbers the Usage page's Spend section says in words (design V6 "Usage and limits"),
// worked out from upstream's insights for the period and the same number of days just before it.
import type { InsightBucket, InsightEntry, InsightTotals, UsageInsights } from "../../../../shared/usage-insights";

export type Metric = "cost" | "tokens";

export const tokensOf = (value: { input: number; cachedInput: number; output: number }) => value.input + value.cachedInput + value.output;
export const bucketValue = (bucket: InsightBucket, metric: Metric) => metric === "cost" ? bucket.costUsd : tokensOf(bucket);
export const totalOf = (totals: InsightTotals, metric: Metric) => metric === "cost" ? totals.costUsd ?? 0 : tokensOf(totals);

/** A bucket's step: "day", "hour" or "month" (a long range is read by month). */
export function stepOf(data: Pick<UsageInsights, "unit" | "buckets">): "day" | "hour" | "month" {
  if (data.unit === "hour") return "hour";
  return data.buckets[0]?.start.length === 7 ? "month" : "day";
}

/** "282% more than the 30 days before.", "12% less than …", or nothing when there is nothing to compare with. */
export function changeText(now: number, before: number, days: number, metric: Metric): string | null {
  if (!(before > 0)) return null;
  const change = (now - before) / before;
  const span = days === 1 ? "the day before" : `the ${days} days before`;
  const what = metric === "cost" ? "" : " tokens";
  if (Math.abs(change) < 0.005) return `About the same as ${span}.`;
  const percent = Math.abs(change) < 0.01 ? "Under 1%" : `${Math.round(Math.abs(change) * 100).toLocaleString()}%`;
  return `${percent} ${change > 0 ? "more" : "less"}${what} than ${span}.`;
}

/** The bucket that cost (or used) the most; the first one on a tie; null when nothing ran. */
export function busiest(buckets: readonly InsightBucket[], metric: Metric): InsightBucket | null {
  let top: InsightBucket | null = null;
  for (const bucket of buckets) if (bucketValue(bucket, metric) > (top ? bucketValue(top, metric) : 0)) top = bucket;
  return top;
}

/** Spend (or tokens) a day, over every day of the period, quiet days included. */
export function averagePer(data: Pick<UsageInsights, "buckets" | "totals" | "unit">, metric: Metric): number {
  const count = stepOf(data) === "day" ? Math.max(data.totals.days, data.buckets.length, 1) : Math.max(data.buckets.length, 1);
  return totalOf(data.totals, metric) / count;
}

/** Bars to show under the y axis: an index for each of five evenly spaced labels, first and last included. */
export function axisLabels(count: number, labels = 5): number[] {
  if (count <= 0) return [];
  if (count <= labels) return Array.from({ length: count }, (_, index) => index);
  return Array.from({ length: labels }, (_, index) => Math.round((index * (count - 1)) / (labels - 1)));
}

export interface Leader { key: string; label: string; value: number }

/** The first `limit` entries by size, and what the rest add up to. */
export function leaders(entries: readonly InsightEntry[], metric: Metric, limit: number): { top: Leader[]; others: number; restValue: number; total: number } {
  const all = entries
    .map((entry) => ({ key: entry.key, label: entry.label, value: metric === "cost" ? entry.costUsd ?? 0 : tokensOf(entry) }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value);
  const top = all.slice(0, limit);
  const rest = all.slice(limit);
  return { top, others: rest.length, restValue: rest.reduce((sum, entry) => sum + entry.value, 0), total: all.length };
}

/** "Up from $0.03", "Down from 47s", "Same as before"; null when the earlier period had none. */
export function compareText(now: number | null, before: number | null, text: (value: number) => string): string | null {
  if (now === null || before === null || !(before > 0)) return null;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return "Same as before";
  return `${change > 0 ? "Up" : "Down"} from ${text(before)}`;
}

/** "6s faster", "3s slower" for the average turn; null when there is nothing to compare with. */
export function speedText(now: number | null, before: number | null): string | null {
  if (now === null || before === null || !(before > 0)) return null;
  const seconds = Math.round(Math.abs(now - before) / 1000);
  if (seconds < 1) return "Same as before";
  return `${seconds}s ${now < before ? "faster" : "slower"}`;
}

export const costPerTurn = (value: { costUsd: number | null; turns: number; unpriced: number }) => {
  const priced = value.turns - value.unpriced;
  return priced > 0 && value.costUsd !== null ? value.costUsd / priced : null;
};
export const turnTime = (value: { durationMs: number; timedTurns: number }) => value.timedTurns ? value.durationMs / value.timedTurns : null;
export const cacheShare = (value: Pick<InsightTotals, "input" | "cachedInput">) =>
  value.input + value.cachedInput > 0 ? value.cachedInput / (value.input + value.cachedInput) : null;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const PLURAL_DAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"] as const;

/** Upstream's `hours[weekday][hour]` (Sunday first) as the design's rows, Monday first. */
export function weekRows(hours: readonly (readonly number[])[]): Array<{ day: (typeof WEEKDAYS)[number]; cells: number[] }> {
  return WEEKDAYS.map((day, index) => ({ day, cells: Array.from({ length: 24 }, (_, hour) => hours[(index + 1) % 7]?.[hour] ?? 0) }));
}

export function hourText(hour: number): string {
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${hour < 12 ? "AM" : "PM"}`;
}

/** "Mondays around 5 PM"; null when nothing ran. */
export function busiestHour(hours: readonly (readonly number[])[]): string | null {
  let top = { day: -1, hour: -1, turns: 0 };
  weekRows(hours).forEach((row, day) => row.cells.forEach((turns, hour) => { if (turns > top.turns) top = { day, hour, turns }; }));
  return top.turns > 0 ? `${PLURAL_DAYS[top.day]} around ${hourText(top.hour)}` : null;
}

/** How much of the accent a heatmap cell takes: 0 for an empty hour, then 6% to 99% of the busiest. */
export function heatShare(turns: number, max: number): number {
  return turns > 0 && max > 0 ? Math.round(6 + (93 * turns) / max) : 0;
}

/** `values` added up into `parts` runs of neighbours, so a month of days draws as a week-like line. */
export function squeeze(values: readonly number[], parts = 7): number[] {
  if (values.length <= parts) return [...values];
  return Array.from({ length: parts }, (_, part) => {
    const from = Math.floor((part * values.length) / parts);
    const to = Math.floor(((part + 1) * values.length) / parts);
    return values.slice(from, to).reduce((sum, value) => sum + value, 0);
  });
}

/** SVG points through `values` across the box, the largest `pad` from the top, zero `pad` from the bottom. */
export function sparkPoints(values: readonly number[], width: number, height: number, pad = 3): string {
  if (values.length === 0) return "";
  const max = Math.max(...values);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values.map((value, index) => {
    const y = max > 0 ? height - pad - ((height - pad * 2) * value) / max : height - pad;
    return `${Math.round(index * step * 10) / 10},${Math.round(y * 10) / 10}`;
  }).join(" ");
}

export interface TokenKinds { cached: number; fresh: number; output: number; total: number }

export function tokenKinds(totals: Pick<InsightTotals, "input" | "cachedInput" | "output">): TokenKinds {
  return { cached: totals.cachedInput, fresh: totals.input, output: totals.output, total: tokensOf(totals) };
}

/** "$189.79 left. 75% used", or how far past the budget the month is. */
export function budgetLine(monthlyUsd: number, spentUsd: number, money: (value: number) => string): string {
  const used = monthlyUsd > 0 ? Math.round((spentUsd / monthlyUsd) * 100) : 0;
  if (spentUsd >= monthlyUsd) return `Used up. ${money(spentUsd - monthlyUsd)} over`;
  return `${money(monthlyUsd - spentUsd)} left. ${used}% used`;
}
