// Growth99 customization: the nav's "AI limits left" card. One row per connected provider with what is left of its
// tightest limit; hovering or focusing a row shows the provider's windows, its accounts and when the limits reset.
// Limits are admins' (upstream's /api/plan-usage and Growth99's /api/growth99/usage/limits), as on the Usage page.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { useStoreSelector } from "@/state/store-select";
import { useLimitReports } from "../screens/team-apps-usage/AccountLimits";
import { resetClock, resetIn, toneOf, type Meter } from "../screens/team-apps-usage/limits-left";
import { limitTipPlace } from "./floating-tip";
import { ProviderTile } from "./ProviderTile";
import { providerLimits, providerStatus, windowName, windowPhrase, type ProviderLimit } from "./provider-limits";

const ARROW = "M9 6l6 6-6 6";
const CLOSE_DELAY_MS = 140;

export function useProviderLimits(admin: boolean): ProviderLimit[] {
  const reports = useLimitReports(admin);
  const instances = useStoreSelector((state) => state.instances);
  return useMemo(() => providerLimits(instances, reports.plan.value, reports.antigravity.value), [instances, reports.plan.value, reports.antigravity.value]);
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
  return /\d:\d\d/.test(clock) && relative ? `Resets at ${clock}, ${relative.replace(/^resets /, "")}` : `Resets ${clock}`;
}

function LimitTipBody({ limit }: { limit: ProviderLimit }) {
  const status = providerStatus(limit);
  const reset = resetLine(limit.low);
  const canRun = limit.accounts - limit.atLimit;
  return (
    <>
      <span className="g99-limit-tip-head">
        <ProviderTile instance={limit.instance} size={34} />
        <span className="g99-limit-tip-name">{limit.long}</span>
        <span className="g99-pill" data-tone={status.tone === "ok" ? undefined : status.tone}>{status.text}</span>
      </span>
      {limit.low ? (
        <span className="g99-limit-tip-big">
          <span className="g99-num" data-tone={limit.tone}>{`${limit.low.left}%`}</span>
          <span>{windowPhrase(limit.low)}</span>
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

export function NavLimits({ onOpen }: { onOpen(): void }) {
  const limits = useProviderLimits(true);
  const tip = useLimitTip();
  const id = useId();
  if (!limits.length) return null;
  const shown = limits.slice(0, 5);
  const openLimit = tip.open && shown.find((limit) => limit.key === tip.open!.key);
  return (
    <div className="g99-nav-limits">
      <button type="button" className="g99-nav-card-head" onClick={onOpen}>
        <span>AI limits left</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ARROW} /></svg>
      </button>
      {shown.map((limit) => (
        <div key={limit.key} className="g99-nav-limit" data-open={tip.open?.key === limit.key ? "" : undefined}
          onPointerEnter={(event) => tip.show(limit.key, event.currentTarget)} onPointerLeave={tip.hover.leave}>
          <button type="button" className="g99-nav-limit-row" onClick={onOpen}
            aria-label={limit.low ? `${limit.long}, ${limit.low.left}% left` : `${limit.long}, limits not shared`}
            aria-describedby={tip.open?.key === limit.key ? id : undefined}
            onFocus={(event) => tip.show(limit.key, event.currentTarget.parentElement!)}
            onBlur={(event) => {
              if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest(".g99-limit-tip"))) tip.hover.leave();
            }}>
            <ProviderTile instance={limit.instance} />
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
