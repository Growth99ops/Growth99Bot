// Growth99 customization: the nav's "Spent in 30 days" card: the total and a line of each day's spend. Admins see the
// server's, department admins their departments'; members see no card. In the folded nav it is one icon that names the
// total.
import { Wallet } from "lucide-react";

import { formatUsd } from "@/lib/usage";
import { useSpend } from "./shell-data";

const ARROW = "M9 6l6 6-6 6";
const WIDTH = 180;
const HEIGHT = 34;

/** The sparkline's path and the area under it, in a 180×34 box. */
export function sparkPaths(daily: readonly number[]): { line: string; area: string } | null {
  if (daily.length < 2) return null;
  const top = Math.max(...daily, 0.0001);
  const points = daily.map((usd, index) => [
    Math.round((index / (daily.length - 1)) * WIDTH * 10) / 10,
    Math.round((HEIGHT - 3 - (usd / top) * (HEIGHT - 6)) * 10) / 10,
  ] as const);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  return { line, area: `${line} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z` };
}

export function NavSpendCard({ onOpen, compact = false }: { onOpen(): void; compact?: boolean }) {
  const spend = useSpend();
  if (!spend) return null;
  const total = formatUsd(spend.total) || "$0";
  if (compact) {
    return (
      <button type="button" className="g99-rail-item g99-nav-spend-compact" data-nav-tip={`Spent in 30 days: ${total}`} onClick={onOpen}
        aria-label={`Spent in 30 days, ${total}. Open Usage`}>
        <Wallet aria-hidden="true" size={18} strokeWidth={1.8} />
      </button>
    );
  }
  const paths = sparkPaths(spend.daily);
  return (
    <button type="button" className="g99-nav-spend" onClick={onOpen} aria-label={`Spent in 30 days, ${total}. Open Usage`}>
      <span className="g99-nav-card-head">
        <span>Spent in 30 days</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ARROW} /></svg>
      </span>
      <span className="g99-nav-spend-total g99-num">{total}</span>
      {paths && (
        <svg aria-hidden="true" className="g99-nav-spark" width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none">
          <path d={paths.area} className="g99-nav-spark-area" />
          <path d={paths.line} className="g99-nav-spark-line" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </button>
  );
}
