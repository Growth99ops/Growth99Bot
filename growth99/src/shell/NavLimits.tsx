// Growth99 customization: the nav's "AI limits left" card, for everyone signed in. One row per connected provider with
// what is left across its accounts; hovering or focusing a row shows the provider's windows, how many accounts can run
// and when the limits reset. Admins read the Usage page's reads (upstream's /api/plan-usage and Growth99's
// /api/growth99/usage/limits) and also see each account by name; everyone else reads the combined summary
// (/api/growth99/usage/limits-summary), which names no account.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { useStoreSelector } from "@/state/store-select";
import type { LimitsSummaryReport } from "../../shared/limits-combined";
import { useLimitReports } from "../screens/team-apps-usage/AccountLimits";
import { resetClock, resetIn, toneOf, windowsLine, type Meter } from "../screens/team-apps-usage/limits-left";
import { useSharedRead } from "../shared-read";
import { limitTipPlace } from "./floating-tip";
import { ProviderTile } from "./ProviderTile";
import { useTick } from "./shell-data";
import { providerLimits, providerLimitsFromSummary, providerStatus, windowName, windowPhrase, type ProviderLimit } from "./provider-limits";

const ARROW = "M9 6l6 6-6 6";
const CLOSE_DELAY_MS = 140;
export const LIMITS_SUMMARY_PATH = "/api/growth99/usage/limits-summary";
const SUMMARY_FRESH_MS = 60_000;
const SUMMARY_EVERY_MS = 5 * 60_000;

/** `admin`: each account's own reads; `member`: the server's combined summary; null reads nothing. */
export function useProviderLimits(reader: "admin" | "member" | null): ProviderLimit[] {
  const reports = useLimitReports(reader === "admin");
  const tick = useTick(SUMMARY_EVERY_MS, reader === "member");
  const summary = useSharedRead<LimitsSummaryReport>(reader === "member" ? LIMITS_SUMMARY_PATH : null, { version: tick, freshMs: SUMMARY_FRESH_MS, bumpFreshMs: SUMMARY_FRESH_MS }).value;
  const instances = useStoreSelector((state) => state.instances);
  return useMemo(() => {
    if (reader === "admin") return providerLimits(instances, reports.plan.value, reports.antigravity.value);
    if (reader === "member" && summary) return providerLimitsFromSummary(summary.providers, instances);
    return [];
  }, [reader, instances, reports.plan.value, reports.antigravity.value, summary]);
}

function Bar({ left, wide = false }: { left: number; wide?: boolean }) {
  return (
    <span className="g99-meter" data-tone={toneOf(left)} data-wide={wide ? "" : undefined} aria-hidden="true">
      <span style={{ width: `${Math.max(left, left > 0 ? 2 : 0)}%` }} />
    </span>
  );
}

function resetLine(low: Meter | undefined): string | null {
  if (!low) return null;
  const clock = resetClock(low.resetsAt);
  if (!clock) return null;
  const relative = resetIn(low.resetsAt);
  if (!relative) return `Resets ${clock}`;
  return `Resets ${/^\d{1,2}:\d\d/.test(clock) ? "at " : ""}${clock}, ${relative.replace(/^resets /, "")}`;
}

function LimitTipBody({ limit }: { limit: ProviderLimit }) {
  const status = providerStatus(limit);
  const reset = resetLine(limit.low);
  const canRun = limit.accounts - limit.atLimit;
  return (
    <>
      <span className="g99-limit-tip-head">
        <ProviderTile instance={limit.instance} driverKind={limit.driverKind} size={34} />
        <span className="g99-limit-tip-name">{limit.long}</span>
        <span className="g99-pill" data-tone={status.tone === "ok" ? undefined : status.tone}>{status.text}</span>
      </span>
      {limit.low ? (
        <span className="g99-limit-tip-big">
          <span className="g99-num" data-tone={limit.tone}>{`${limit.low.left}%`}</span>
          <span>{`${windowPhrase(limit.low)}${limit.low.accounts > 1 ? ` across ${limit.low.accounts} accounts` : ""}`}</span>
        </span>
      ) : (
        <span className="g99-limit-tip-note">{limit.elsewhere?.text ?? "This provider does not share its plan limits."}</span>
      )}
      {limit.more.map((meter) => {
        const clock = resetClock(meter.resetsAt);
        return (
          <span key={`${meter.section ?? ""}:${meter.label}`} className="g99-limit-tip-meter">
            <span className="g99-limit-tip-meter-line"><span>{windowName(meter)}</span><span className="g99-num">{`${meter.left}% left`}</span></span>
            <Bar left={meter.left} wide />
            {clock && <span className="g99-limit-tip-reset">{`Resets ${clock}`}</span>}
          </span>
        );
      })}
      {limit.accounts > 1 && (
        <span className="g99-limit-tip-meter">
          <span className="g99-limit-tip-meter-line"><span>Accounts that can run</span><span className="g99-num">{`${canRun} of ${limit.accounts}`}</span></span>
          <Bar left={Math.round((canRun / limit.accounts) * 100)} wide />
        </span>
      )}
      {limit.each?.map((account, index) => (
        <span key={`${index}:${account.name}`} className="g99-limit-tip-meter">
          <span className="g99-limit-tip-meter-line"><span dir="auto" title={account.name}>{account.name}</span><span className="g99-num">{account.low ? `${account.low.left}% left` : "–"}</span></span>
          {account.low && <Bar left={account.low.left} wide />}
          {account.meters.length > 1 && <span className="g99-limit-tip-reset g99-num">{windowsLine(account.meters)}</span>}
        </span>
      ))}
      {(reset || limit.elsewhere) && (
        <span className="g99-limit-tip-foot">
          {reset ?? <a href={limit.elsewhere!.url} target="_blank" rel="noreferrer">{limit.elsewhere!.link}</a>}
        </span>
      )}
    </>
  );
}

type Hover = { keep(): void; leave(): void };

function FloatingLimitTip({ id, limit, row, hover }: { id: string; limit: ProviderLimit; row: HTMLElement; hover: Hover }) {
  const tip = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const card = tip.current;
    if (!card) return;
    const navRight = row.closest("nav")?.getBoundingClientRect().right ?? 0;
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
    setPlace(limitTipPlace(row.getBoundingClientRect(), navRight, { width: card.offsetWidth, height: card.offsetHeight }, viewport));
  }, [row, limit]);
  const style: CSSProperties = place ? { left: place.left, top: place.top } : { visibility: "hidden" };
  return createPortal(
    <div ref={tip} id={id} role="tooltip" className="g99-limit-tip" data-placed={place ? "" : undefined} style={style}
      onPointerEnter={hover.keep} onPointerLeave={hover.leave} onFocus={hover.keep} onBlur={hover.leave}>
      <LimitTipBody limit={limit} />
    </div>,
    document.body,
  );
}

function useLimitTip() {
  const [open, setOpen] = useState<{ key: string; row: HTMLElement } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const keep = useCallback(() => window.clearTimeout(timer.current), []);
  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(null);
  }, []);
  const leave = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(null), CLOSE_DELAY_MS);
  }, []);
  const show = useCallback((key: string, row: HTMLElement) => {
    window.clearTimeout(timer.current);
    setOpen((now) => (now?.key === key && now.row === row ? now : { key, row }));
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.activeElement?.closest(".g99-limit-tip")) open.row.querySelector<HTMLButtonElement>("button")?.focus();
      close();
    };
    const scrolled = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest(".g99-limit-tip"))) close();
    };
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);
  return { open, show, close, hover: useMemo<Hover>(() => ({ keep, leave }), [keep, leave]) };
}

/** `onOpen` (the Usage page) only for people who can read it; the rows still show their details to everyone. */
export function NavLimits({ admin, onOpen }: { admin: boolean; onOpen?: () => void }) {
  const limits = useProviderLimits(admin ? "admin" : "member");
  const tip = useLimitTip();
  const id = useId();
  if (!limits.length) return null;
  const shown = limits.slice(0, 5);
  const openLimit = tip.open && shown.find((limit) => limit.key === tip.open!.key);
  return (
    <div className="g99-nav-limits">
      {onOpen ? (
        <button type="button" className="g99-nav-card-head" onClick={onOpen}>
          <span>AI limits left</span>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ARROW} /></svg>
        </button>
      ) : <div className="g99-nav-card-head"><span>AI limits left</span></div>}
      {shown.map((limit) => (
        <div key={limit.key} className="g99-nav-limit" data-open={tip.open?.key === limit.key ? "" : undefined}
          onPointerEnter={(event) => tip.show(limit.key, event.currentTarget)} onPointerLeave={tip.hover.leave}>
          <button type="button" className="g99-nav-limit-row" onClick={onOpen}
            aria-label={limit.low ? `${limit.long}, ${limit.low.left}% left${limit.low.accounts > 1 ? ` across ${limit.low.accounts} accounts` : ""}` : `${limit.long}, limits not shared`}
            aria-describedby={tip.open?.key === limit.key ? id : undefined}
            onFocus={(event) => tip.show(limit.key, event.currentTarget.parentElement!)}
            onBlur={(event) => {
              if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest(".g99-limit-tip"))) tip.hover.leave();
            }}>
            <ProviderTile instance={limit.instance} driverKind={limit.driverKind} />
            <span className="g99-nav-limit-name">{limit.short}</span>
            {limit.low ? <Bar left={limit.low.left} /> : <span className="g99-meter" aria-hidden="true" />}
            <span className="g99-nav-limit-left g99-num" data-tone={limit.tone}>{limit.low ? `${limit.low.left}%` : "–"}</span>
          </button>
        </div>
      ))}
      {openLimit && tip.open && <FloatingLimitTip id={id} limit={openLimit} row={tip.open.row} hover={tip.hover} />}
    </div>
  );
}
