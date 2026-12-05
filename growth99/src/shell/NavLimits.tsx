// Growth99 customization: the nav's "AI limits left" card. One row per connected provider with what is left of its
// tightest limit; hovering or focusing a row shows the provider's windows, its accounts and when the limit resets.
// Limits are admins' (upstream's /api/plan-usage and Growth99's /api/growth99/usage/limits), as on the Usage page.
import { useMemo } from "react";

import { useStoreSelector } from "@/state/store-select";
import { useLimitReports } from "../screens/team-apps-usage/AccountLimits";
import { resetClock, resetIn, toneOf, type Meter } from "../screens/team-apps-usage/limits-left";
import { ProviderTile } from "./ProviderTile";
import { providerLimits, providerStatus, windowName, windowPhrase, type ProviderLimit } from "./provider-limits";

const ARROW = "M9 6l6 6-6 6";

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

function LimitTip({ limit }: { limit: ProviderLimit }) {
  const status = providerStatus(limit);
  const reset = resetLine(limit.low);
  const canRun = limit.accounts - limit.atLimit;
  return (
    <span role="tooltip" className="g99-limit-tip">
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
      {limit.more.slice(0, 2).map((meter) => (
        <span key={`${meter.section ?? ""}:${meter.label}`} className="g99-limit-tip-meter">
          <span className="g99-limit-tip-meter-line"><span>{windowName(meter)}</span><span className="g99-num">{`${meter.left}% left`}</span></span>
          <Bar left={meter.left} wide />
        </span>
      ))}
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
    </span>
  );
}

export function NavLimits({ onOpen }: { onOpen(): void }) {
  const limits = useProviderLimits(true);
  if (!limits.length) return null;
  return (
    <div className="g99-nav-limits">
      <button type="button" className="g99-nav-card-head" onClick={onOpen}>
        <span>AI limits left</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ARROW} /></svg>
      </button>
      {limits.slice(0, 5).map((limit) => (
        <div key={limit.key} className="g99-nav-limit">
          <button type="button" className="g99-nav-limit-row" onClick={onOpen}
            aria-label={limit.low ? `${limit.long}, ${limit.low.left}% left` : `${limit.long}, limits not shared`}>
            <ProviderTile instance={limit.instance} />
            <span className="g99-nav-limit-name">{limit.short}</span>
            {limit.low ? <Bar left={limit.low.left} /> : <span className="g99-meter" aria-hidden="true" />}
            <span className="g99-nav-limit-left g99-num" data-tone={limit.tone}>{limit.low ? `${limit.low.left}%` : "–"}</span>
          </button>
          <LimitTip limit={limit} />
        </div>
      ))}
    </div>
  );
}
