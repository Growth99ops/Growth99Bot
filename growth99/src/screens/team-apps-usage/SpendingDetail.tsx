// Growth99 customization: the Usage page's spending sections, loaded when the page opens.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { SettingsEmptyRow, SettingsGroup, SettingsLook, SettingsRows, SIMPLE_CARD } from "@/components/SettingsPrimitives";
import { RunRow, usageGroupLabel } from "@/components/UsageSection";
import { UsageInsightsPanel, type InsightMetric } from "@/components/usage/UsageInsights";
import { listenLiveFrames } from "@/lib/live-events";
import { fetchTraces, localPeriodRange, type UsagePeriod } from "@/lib/usage-trace";
import type { TraceList } from "../../../../shared/usage-trace";

const LIVE_REFRESH_MS = 4000;
const TraceView = lazy(() => import("@/components/usage/TraceView").then((module) => ({ default: module.TraceView })));

/** Upstream's Settings → Spending, as is: the overview and chart, turns, cost per turn, cache hit rate, turn time, when
 * work happened, tokens by type, spend by person, the breakdown by bot, model, person and more, then every run with its
 * detailed breakdown. */
export function SpendingDetail({ period, metric }: { period: UsagePeriod; metric: InsightMetric }) {
  const range = useMemo(() => localPeriodRange(period), [period]);
  const [version, setVersion] = useState(0);
  const [list, setList] = useState<TraceList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; at: number } | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let current = true;
    setOpen(null);
    void fetchTraces(range)
      .then((next) => { if (current) { setList(next); setError(null); } })
      .catch((cause) => { if (current) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { current = false; };
  }, [range, version]);

  useEffect(() => listenLiveFrames({
    onFrame: (frame) => {
      if (frame.kind !== "runtime" || pending.current) return;
      const type = (frame.event as { type?: string } | undefined)?.type;
      if (type !== "turn.started" && type !== "turn.completed") return;
      pending.current = setTimeout(() => { pending.current = null; setVersion((value) => value + 1); }, LIVE_REFRESH_MS);
    },
    onMissedFrames: () => setVersion((value) => value + 1),
  }), []);
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current); }, []);

  const more = () => {
    if (!list?.next) return;
    void fetchTraces(range, list.next).then((page) => setList((current) => current ? { ...page, roots: [...current.roots, ...page.roots] } : page));
  };

  return (
    <SettingsLook.Provider value={true}>
      <div data-settings-look="simple" data-growth99="usage-spending" className="g99-usage-spending">
        {open ? (
          <Suspense fallback={<p role="status" className="g99-usage-intro">Loading the run…</p>}>
            <TraceView id={open.id} at={open.at} actions={(
              <button type="button" onClick={() => setOpen(null)} className="settings-quiet cursor-pointer">Back to runs</button>
            )} />
          </Suspense>
        ) : <>
          <UsageInsightsPanel range={range} version={version} metric={metric} groupLabel={usageGroupLabel} card={SIMPLE_CARD} />
          {error && <p role="alert" className="g99-usage-intro text-danger">{error}</p>}
          <SettingsGroup label="Runs" block="runs">
            <SettingsRows>
              {list && !list.roots.length && <SettingsEmptyRow>No runs in this period.</SettingsEmptyRow>}
              {list?.roots.length ? <ul className="flex flex-col p-1">{list.roots.map((root) => <RunRow key={root.id} root={root} onOpen={() => setOpen({ id: root.id, at: root.startedAt })} />)}</ul> : null}
              {list?.next !== undefined && <div className="px-4 py-2"><button type="button" onClick={more} className="settings-quiet cursor-pointer">Show more</button></div>}
            </SettingsRows>
          </SettingsGroup>
        </>}
      </div>
    </SettingsLook.Provider>
  );
}
