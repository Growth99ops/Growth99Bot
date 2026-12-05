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
