// Growth99 customization: the parts of the Usage page (design V6 "Usage and limits") around Spend: the headline strip
// at the top, "When work happens", "Tokens by type" and "Alerts and budget". Read from upstream's insights, upstream's
// monthly spend limit (`budget` in `/api/usage`) and the limits the Limits left cards read.
import type { CSSProperties, ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { entitledTo, type BudgetState } from "@/components/UsageBudget";
import { formatTokens, usdText } from "@/lib/usage";
import { formatCost, localPeriodRange } from "@/lib/usage-trace";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { UsageInsights } from "../../../../shared/usage-insights";
import { useSharedRead } from "../../shared-read";
import type { ProviderSummary } from "./LimitCards";
import { meterName, resetClock, toneOf } from "./limits-left";
import { closeGrowth99Usage } from "./usage-page-state";
import { budgetLine, busiestHour, cacheShare, heatShare, hourText, tokenKinds, weekRows } from "./usage-spend";

interface UsageSummaryAnswer { budget: BudgetState | null }

/** Upstream's monthly spend limit and what the month has spent so far; null when none is set or the licence has none. */
export function useBudget(admin: boolean, version: number): BudgetState | null {
  const entitled = useStoreSelector((state) => entitledTo(state.config, "budgets"));
  const today = localPeriodRange("today");
  const path = admin && entitled ? `/api/usage?from=${encodeURIComponent(today.from)}&to=${encodeURIComponent(today.to)}&groupBy=bot` : null;
  return useSharedRead<UsageSummaryAnswer>(path, { version }).value?.budget ?? null;
}

const money = (value: number) => usdText(value, value >= 100 || Number.isInteger(value) ? 0 : 2);

function Cell({ href, label, value, note, tone, children, onJump }: {
  href: string;
  label: string;
  value: string;
  note: string;
  tone?: "warning";
  children?: ReactNode;
  onJump(): void;
}) {
  return (
    <a className="g99-u-top-cell" href={href} onClick={(event) => { event.preventDefault(); onJump(); }}>
      <span className="g99-u-top-label">{label}</span>
      <span className="g99-u-top-value g99v-num">{value}</span>
      {children}
      <span className="g99-u-top-note" data-tone={tone}>{note}</span>
    </a>
  );
}

function limitsCell(cards: readonly ProviderSummary[], now = Date.now()): { value: string; note: string; tone?: "warning" } | null {
  const shown = cards.filter((card) => card.low);
  if (!shown.length) return null;
  const low = shown.filter((card) => toneOf(card.low!.left) !== "ok");
  const worst = shown[0]!;
  const clock = resetClock(worst.low!.resetsAt, now);
  const note = `${worst.group.label} ${meterName(worst.low!)}: ${worst.low!.left}% left${clock ? `, resets ${clock}` : ""}`;
  return low.length
    ? { value: `${low.length} of ${shown.length} low`, note, tone: "warning" }
    : { value: shown.length === 1 ? "Healthy" : `All ${shown.length} healthy`, note };
}

export function UsageTopStrip({ label, spent, change, budget, limits, onJump }: {
  label: string;
  spent: number;
  change: string;
  budget: BudgetState | null;
  limits: readonly ProviderSummary[] | null;
  onJump(where: "spend" | "limits"): void;
}) {
  const limit = limits ? limitsCell(limits) : null;
  return (
    <section className="g99-u-top" aria-label="This period at a glance">
      <Cell href="#g99-usage-spend" label={`Spent, ${label.toLowerCase()}`} value={formatCost(spent)} note={change} onJump={() => onJump("spend")} />
      {budget && (
        <Cell href="#g99-usage-spend" label="Monthly budget" value={money(budget.monthlyUsd)} note={budgetLine(budget.monthlyUsd, budget.spentUsd, money)}
          tone={budget.warn || budget.exceeded ? "warning" : undefined} onJump={() => onJump("spend")}>
          <span aria-hidden="true" className="g99-u-top-bar" data-tone={budget.exceeded ? "danger" : budget.warn ? "warning" : undefined}>
            <span style={{ width: `${Math.min(100, Math.max(0, budget.percent))}%` }} />
          </span>
        </Cell>
      )}
      {limit && <Cell href="#g99-usage-limits" label="AI limits" value={limit.value} note={limit.note} tone={limit.tone} onJump={() => onJump("limits")} />}
    </section>
  );
}

function zoneName(): string {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZoneName: "longGeneric" }).formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value;
    return name ? `${name.replace(/ (Standard )?Time$/u, "")} time` : "local time";
  } catch {
    return "local time";
  }
}

export function WhenWorkHappens({ data }: { data: UsageInsights }) {
  const rows = weekRows(data.hours);
  const max = Math.max(0, ...rows.flatMap((row) => row.cells));
  const busiest = busiestHour(data.hours);
  return (
    <section className="g99v-card" aria-labelledby="g99-u-hours-title">
      <div className="g99v-card-head">
        <div>
          <h2 id="g99-u-hours-title">When work happens</h2>
          <p>{`Turns by hour, ${zoneName()}`}</p>
        </div>
        {busiest && <span className="g99-u-head-note">{`Busiest: ${busiest}`}</span>}
      </div>
      <div className="g99-u-heat" role="img" aria-label={busiest ? `Turns by weekday and hour. Busiest: ${busiest}.` : "No turns in this period."}>
        {rows.map((row) => (
          <div key={row.day} className="g99-u-heat-row">
            <span aria-hidden="true">{row.day}</span>
            {row.cells.map((turns, hour) => (
              <span key={hour} aria-hidden="true" className="g99-u-heat-cell" title={`${row.day} ${hourText(hour)}: ${turns.toLocaleString()} ${turns === 1 ? "turn" : "turns"}`}
                style={{ "--g99-heat": `${heatShare(turns, max)}%` } as CSSProperties} />
            ))}
          </div>
        ))}
        <div aria-hidden="true" className="g99-u-heat-axis">
          <span />
          {[0, 6, 12, 18].map((hour) => <span key={hour}>{hourText(hour)}</span>)}
        </div>
      </div>
    </section>
  );
}

const KINDS = [
  { key: "cached", label: "Cache reads", color: "var(--g99v-accent)" },
  { key: "fresh", label: "Fresh input", color: "#5B8CFF" },
  { key: "output", label: "Output", color: "#FFB84D" },
] as const;

export function TokensByType({ data }: { data: UsageInsights }) {
  const kinds = tokenKinds(data.totals);
  const share = cacheShare(data.totals);
  return (
    <section className="g99v-card" aria-labelledby="g99-u-kinds-title">
      <div className="g99v-card-head">
        <div>
          <h2 id="g99-u-kinds-title">Tokens by type</h2>
          <p>{`${formatTokens(kinds.total)} in total`}</p>
        </div>
      </div>
      {kinds.total > 0 && (
        <div aria-hidden="true" className="g99-u-share">
          {KINDS.filter((kind) => kinds[kind.key] > 0).map((kind) => <span key={kind.key} style={{ flex: `${kinds[kind.key]} 1 0`, minWidth: 6, background: kind.color }} />)}
        </div>
      )}
      {KINDS.map((kind) => (
        <div key={kind.key} className="g99-u-provider">
          <span aria-hidden="true" className="g99-u-provider-dot" style={{ background: kind.color }} />
          <span className="g99-u-provider-name">{kind.label}</span>
          <span className="g99-u-kind-value g99v-num">{formatTokens(kinds[kind.key])}</span>
        </div>
      ))}
      <div className="g99-u-card-foot">
        {share === null ? "No input read in this period." : `${Math.round(share * 100)}% of input was read from the cache this period, not sent fresh.`}
      </div>
    </section>
  );
}

export function AlertsAndBudget({ budget }: { budget: BudgetState | null }) {
  const dispatch = useStoreDispatch();
  const monthly = useStoreSelector((state) => state.config?.budgets?.monthlyUsd);
  const warnAt = useStoreSelector((state) => state.config?.budgets?.warnAtPercent ?? 80);
  const cap = budget?.monthlyUsd ?? (typeof monthly === "number" && monthly > 0 ? monthly : null);
  const open = () => { closeGrowth99Usage(); dispatch({ type: "toggleAppSettings", open: true, section: "usage" }); };
  return (
    <section className="g99v-card g99-u-alerts" aria-labelledby="g99-u-alerts-title">
      <div className="g99v-card-head">
        <div><h2 id="g99-u-alerts-title">Alerts and budget</h2></div>
      </div>
      <div>
        <div className="g99-u-alert-row">
          <div>
            <div>Monthly spending budget</div>
            <div>{`Bots start no new turn once the month's spend reaches it. Admins are told at ${warnAt}%.`}</div>
          </div>
          <button type="button" className="g99-u-select" onClick={open}>
            {cap === null ? "No budget" : `${money(cap)} a month`}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function useBudgetEntitled(): boolean {
  return useStoreSelector((state) => entitledTo(state.config, "budgets"));
}
