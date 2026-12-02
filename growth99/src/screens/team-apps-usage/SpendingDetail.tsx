// Growth99 customization: the Usage page's charts, loaded when the page opens: upstream's Settings → Spending overview,
// turns, cost per turn, cache hit rate, turn time, when work happened, tokens by type and spend by person. The
// breakdown table is left out (team-apps-usage.css), and runs stay in Settings → Spending.
import { useEffect, useMemo, useRef, useState } from "react";

import { SettingsLook, SIMPLE_CARD } from "@/components/SettingsPrimitives";
import { usageGroupLabel } from "@/components/UsageSection";
import { UsageInsightsPanel, type InsightMetric } from "@/components/usage/UsageInsights";
import { listenLiveFrames } from "@/lib/live-events";
import { localPeriodRange, type UsagePeriod } from "@/lib/usage-trace";

const LIVE_REFRESH_MS = 4000;

export function SpendingDetail({ period, metric }: { period: UsagePeriod; metric: InsightMetric }) {
  const range = useMemo(() => localPeriodRange(period), [period]);
  const [version, setVersion] = useState(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  return (
    <SettingsLook.Provider value={true}>
      <div data-settings-look="simple" data-growth99="usage-spending" className="g99-usage-spending">
        <UsageInsightsPanel range={range} version={version} metric={metric} groupLabel={usageGroupLabel} card={SIMPLE_CARD} />
      </div>
    </SettingsLook.Provider>
  );
}
