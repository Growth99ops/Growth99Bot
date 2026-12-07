// Growth99 customization: the Usage page's "Limits left" (design V6): a card per connected provider with a ring for what
// is left across its accounts (growth99/shared/limits-combined.ts), each account (or each limit window) as a bar, when it resets and which bots use it; a banner when a
// provider is running low. Every number is what is LEFT, read as AccountLimits reads it (upstream's `/api/plan-usage`
// and Growth99's `agy usage` reading for Antigravity). "Details" opens every account's own tile.
import { useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { InstanceProviderMark } from "@/components/ProviderIcons";
import { api, type Bot, type InstanceInfo } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { poolOn, POOL_PATH, setAccountPool, useAccountPool, type PoolSettings } from "../../pool/pool-settings";
import { AccountTiles, readState, rowMeters, useAccountUsage, useShown, type LimitReports, type ProviderGroup } from "./AccountLimits";
import { robotColor } from "./Growth99Robot";
import { atLimitText, combineAccounts, type CombinedWindow } from "../../../shared/limits-combined";
import { accountName, meterName, resetClock, resetIn, tightest, toneOf, usageElsewhere, whyNoLimits, windowsLine, type Meter, type PlanProvider } from "./limits-left";
import { RingGauge } from "./RingGauge";
import { closeGrowth99Usage } from "./usage-page-state";

export interface ProviderSummary {
  group: ProviderGroup;
  /** The provider's tightest window across its accounts. */
  low: CombinedWindow | undefined;
  /** Every window across its accounts, the headline included. */
  windows: CombinedWindow[];
  accounts: Array<{ instance: InstanceInfo; low: Meter | undefined; meters: Meter[] }>;
  atLimit: number;
}

export function summarize(group: ProviderGroup, metersFor: (instance: InstanceInfo) => Meter[], now = Date.now()): ProviderSummary {
  const each = group.accounts.map((instance) => ({ instance, meters: metersFor(instance) }));
  const combined = combineAccounts(each.map(({ meters }) => meters), now);
  return { group, accounts: each.map(({ instance, meters }) => ({ instance, meters, low: tightest(meters) })), low: combined.low, windows: combined.windows, atLimit: combined.atLimit };
}

/** Every connected provider's summary, least left first. */
export function useProviderSummaries(reports: LimitReports): ProviderSummary[] {
  const { rows, providers } = useShown(reports);
  return byLeastLeft(providers.map((group) => summarize(group, rowMeters(rows))));
}

/** Least left first; providers that show no limits last. */
export function byLeastLeft(cards: readonly ProviderSummary[]): ProviderSummary[] {
  return [...cards].sort((a, b) => (a.low?.left ?? Number.POSITIVE_INFINITY) - (b.low?.left ?? Number.POSITIVE_INFINITY));
}

export function pillOf(card: ProviderSummary): { tone: "ok" | "warning" | "danger" | "idle"; text: string } {
  if (!card.low) return { tone: "idle", text: "Limits not shown" };
  const tone = toneOf(card.low.left);
  const limited = atLimitText({ accounts: card.accounts.length, atLimit: card.atLimit });
  if (limited) return { tone: tone === "danger" || card.atLimit >= card.accounts.length ? "danger" : "warning", text: limited };
  if (tone === "ok") return { tone, text: "Healthy" };
  return { tone, text: tone === "warning" ? "Running low" : "At limit" };
}

/** "Resets at 5:30 AM, in 9h 20m". */
export function resetLine(meter: Meter | undefined, now = Date.now()): string | null {
  if (!meter) return null;
  const clock = resetClock(meter.resetsAt, now);
  if (!clock) return null;
  const relative = resetIn(meter.resetsAt, now)?.replace(/^resets /u, "");
  return `Resets ${/^\d{1,2}:\d\d/u.test(clock) ? "at " : ""}${clock}${relative ? `, ${relative}` : ""}`;
}

function planLine(card: ProviderSummary, pooled: boolean, rows: ReadonlyMap<string, PlanProvider>): string {
  const count = card.accounts.length;
  if (count > 1) return pooled ? `Pool of ${count} accounts` : `${count} accounts`;
  const instance = card.accounts[0]?.instance;
  const plan = instance ? rows.get(instance.instanceId)?.plan : null;
  if (plan) return `${plan} plan`;
  if (instance?.access === "api" || instance?.access === "custom") return "Pay-per-use key";
  return instance?.snapshot.account?.email?.trim() || "Signed in";
}

const leftText = (meter: Meter | undefined) => !meter ? "No limits shown" : meter.left <= 0 ? "At limit" : `${meter.left}% left`;

function Bar({ label, meter, value, detail }: { label: string; meter: Meter | undefined; value?: string; detail?: string }) {
  const tone = meter ? toneOf(meter.left) : "ok";
  return (
    <div className="g99-u-meter" data-tone={tone}>
      <div className="g99-u-meter-head">
        <span dir="auto" title={label}>{label}</span>
        <span className="g99v-num" data-tone={meter && meter.left <= 0 ? "danger" : undefined}>{value ?? leftText(meter)}</span>
      </div>
      <span aria-hidden="true" className="g99v-bar"><span style={{ width: `${meter ? Math.max(meter.left, meter.left > 0 ? 2 : 0) : 0}%` }} /></span>
      {detail && <span className="g99-u-meter-detail g99v-num">{detail}</span>}
    </div>
  );
}

function Faces({ bots }: { bots: Bot[] }) {
  if (!bots.length) return <span>No bot uses it</span>;
  const shown = bots.slice(0, 3);
  return (
    <span className="g99-u-faces" aria-label={`${bots.length} ${bots.length === 1 ? "bot uses" : "bots use"} it`}>
      {shown.map((bot) => (
        <span key={bot.id} className="g99-u-face" title={bot.name}>
          <span aria-hidden="true" className="g99v-plate" style={{ width: 22, height: 22, "--g99-id": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties}>
            <BotAvatar bot={bot} size={16} animated={false} label="" />
          </span>
        </span>
      ))}
      {bots.length > shown.length && <span className="g99-u-faces-more g99v-num">{`and ${bots.length - shown.length} more`}</span>}
    </span>
  );
}

function ProviderCard({ card, wide, pooled, rows, bots, details }: {
  card: ProviderSummary;
  wide: boolean;
  pooled: boolean;
  rows: ReadonlyMap<string, PlanProvider>;
  bots: Bot[];
  details(id: string): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { group, low, accounts } = card;
  const pill = pillOf(card);
  const multi = accounts.length > 1;
  const single = accounts[0]?.instance;
  const meters = !multi && single ? rowMeters(rows)(single) : [];
  const elsewhere = !low && single ? usageElsewhere(single) : null;
  const detailsId = `g99-u-accounts-${group.key.replace(/[^\w-]/gu, "-")}`;
  const reset = resetLine(low);
  const room = accounts.filter((account) => account.low && account.low.left > 5).length;
  return (
    <section className="g99-u-limit" data-wide={wide ? "" : undefined} aria-labelledby={`${detailsId}-name`}>
      <div className="g99-u-limit-head">
        <span aria-hidden="true" className="g99-u-tile">{single && <InstanceProviderMark instance={single} size={22} subtle />}</span>
        <div className="g99-u-limit-name">
          <div id={`${detailsId}-name`}>{group.label}</div>
          <div>{planLine(card, pooled, rows)}</div>
        </div>
        <span className="g99v-pill" data-tone={pill.tone === "ok" ? undefined : pill.tone}><span aria-hidden="true" />{pill.text}</span>
      </div>
      {low ? (
        <div className="g99-u-limit-body">
          <div className="g99-u-limit-ring">
            <RingGauge left={low.left} size={wide ? 140 : 124} caption={`left · ${low.label}`} label={`${low.left}% of ${meterName(low)} left${low.accounts > 1 ? ` across ${low.accounts} accounts` : ""}`} />
            {wide && multi && (
              <div className="g99-u-limit-count">
                <div className="g99v-num">{room.toLocaleString()}</div>
                <div>{`of ${accounts.length} accounts can run`}</div>
                {card.atLimit > 0 && <div data-tone="warning">{`${card.atLimit} at ${card.atLimit === 1 ? "its" : "their"} limit`}</div>}
              </div>
            )}
            {multi && card.windows.length > 1 && (
              <ul className="g99-u-limit-windows" aria-label={`${group.label} limits across ${accounts.length} accounts`}>
                {card.windows.map((window) => (
                  <li key={meterName(window)} data-tone={toneOf(window.left)}>
                    <span>{meterName(window)}</span>
                    <span className="g99v-num">{leftText(window)}</span>
                    {resetClock(window.resetsAt) && <span>{`Resets ${resetClock(window.resetsAt)}`}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="g99-u-limit-bars" data-grid={wide && multi ? "" : undefined}>
            {multi
              ? accounts.map(({ instance, low: accountLow, meters: accountMeters }, index) => (
                <Bar key={instance.instanceId} meter={accountLow} label={accountName(instance, rows.get(instance.instanceId), index)}
                  detail={accountMeters.length > 1 ? windowsLine(accountMeters) : undefined} />
              ))
              : meters.map((meter) => <Bar key={meterName(meter)} meter={meter} label={meterName(meter)} />)}
          </div>
        </div>
      ) : (
        <p className="g99-u-limit-empty">
          {elsewhere ? <>{`${elsewhere.text} `}<a href={elsewhere.url} target="_blank" rel="noreferrer" className="g99v-link">{elsewhere.link}</a></>
            : single ? whyNoLimits(single, rows.get(single.instanceId), { reading: false, antigravityReading: false, antigravityFailed: false })
              : "No limits shown."}
        </p>
      )}
      <div className="g99-u-limit-foot">
        <span>{reset ?? (low ? "No reset time shown" : "")}</span>
        <span className="g99-u-limit-foot-end">
          <Faces bots={bots} />
          <button type="button" className="g99v-link" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((now) => !now)}>{open ? "Hide accounts" : "Details"}</button>
        </span>
      </div>
      {open && details(detailsId)}
    </section>
  );
}

function updatedText(reports: LimitReports, now = Date.now()): string {
  const at = Math.max(Date.parse(reports.plan.value?.fetchedAt ?? "") || 0, Date.parse(reports.antigravity.value?.fetchedAt ?? "") || 0);
  if (!at) return reports.plan.loading ? "Reading now." : "";
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "Updated just now.";
  if (minutes < 2) return "Updated a minute ago.";
  if (minutes < 60) return `Updated ${minutes} minutes ago.`;
  return `Updated at ${new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`;
}

export function LimitsSection({ reports, range, version }: { reports: LimitReports; range: { from: string; to: string }; version?: number }) {
  const dispatch = useStoreDispatch();
  const allBots = useStoreSelector((state) => state.bots);
  const pool = useAccountPool();
  const usage = useAccountUsage(true, range, version);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { rows, providers } = useShown(reports);
  const state = readState(reports);
  const metersFor = rowMeters(rows);
  const cards = byLeastLeft(providers.map((group) => summarize(group, metersFor)));
  const visible = allBots.filter((bot) => !bot.hidden);
  const botsOn = (group: ProviderGroup) => visible.filter((bot) => group.accounts.some((instance) => instance.instanceId === bot.modelSelection?.instanceId));
  const using = (instanceId: string) => visible.filter((bot) => bot.modelSelection?.instanceId === instanceId).length;
  const loading = reports.plan.loading || reports.antigravity.loading;
  const error = saveError ?? reports.plan.error;
  const anyPooled = providers.some((group) => group.accounts.length > 1 && poolOn(pool, group.driverKind));
  const worst = cards.find((card) => card.low && toneOf(card.low.left) !== "ok");
  const openAi = () => { closeGrowth99Usage(); dispatch({ type: "toggleAppSettings", open: true, section: "ai" }); };
  const saveOthers = async (otherProviders: boolean) => {
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ otherProviders }) }));
      setSaveError(null);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  const [first, ...rest] = cards;
  const card = (summary: ProviderSummary, wide: boolean) => (
    <ProviderCard key={summary.group.key} card={summary} wide={wide} pooled={poolOn(pool, summary.group.driverKind)} rows={rows} bots={botsOn(summary.group)}
      details={(id) => <AccountTiles id={id} group={summary.group} rows={rows} state={state} using={using} usage={(instanceId) => usage[instanceId]} />} />
  );

  return (
    <div id="g99-usage-limits" className="g99-u-section" data-growth99="ai-accounts">
      <div className="g99-u-section-head">
        <div>
          <h2>Limits left</h2>
          <p>{[`Your ${cards.length} connected AI ${cards.length === 1 ? "provider" : "providers"}.`, updatedText(reports)].filter(Boolean).join(" ")}</p>
        </div>
        <span className="g99-u-section-links">
          <button type="button" className="g99v-link" disabled={loading} onClick={reports.refresh}>{loading ? "Refreshing…" : "Refresh"}</button>
          <button type="button" className="g99v-link" onClick={openAi}>Manage providers</button>
        </span>
      </div>
      {error && <p role="alert" className="g99-u-error">{error}</p>}
      {worst?.low && (
        <section className="g99-u-banner" aria-label={`${worst.group.label} is running low`}>
          <span aria-hidden="true" className="g99-u-banner-icon"><AlertTriangle size={19} /></span>
          <div className="g99-u-banner-text">
            <div>{worst.accounts.length > 1 && worst.atLimit > 0
              ? `${worst.atLimit} of ${worst.accounts.length} ${worst.group.label} accounts are at their limit`
              : toneOf(worst.low.left) === "danger" ? `${worst.group.label} is at its limit` : `${worst.group.label} is running low`}</div>
            <div>{`${meterName(worst.low)}: ${worst.low.left}% left${resetLine(worst.low) ? `. ${resetLine(worst.low)}` : ""}. Bots on it move to their backup AI at the limit, when they have one.`}</div>
          </div>
          <button type="button" className="g99v-btn" data-variant="primary" onClick={openAi}>{`Add a ${worst.group.label} account`}</button>
        </section>
      )}
      {first && card(first, true)}
      {rest.length > 0 && <div className="g99-u-limit-grid">{rest.map((summary) => card(summary, false))}</div>}
      {!cards.length && <p className="g99-u-note">{reports.plan.value || reports.plan.error ? "No AI account is connected yet." : "Reading accounts…"}</p>}
      {anyPooled && (
        <label className="g99-pool-row g99-u-others">
          <input type="checkbox" checked={pool.otherProviders} onChange={(event) => void saveOthers(event.target.checked)} />
          <span className="g99-pool-text">
            <span className="g99-pool-title">Also use other providers</span>
            <span className="g99-usage-caption">When every account of a pooled provider is limited, try other providers&apos; accounts on their default model.</span>
          </span>
        </label>
      )}
    </div>
  );
}
