// Growth99 customization: the Usage page's charts, loaded when the page opens: upstream's Settings → Spending overview,
// when work happened, tokens by type and spend by person. The page's own headline numbers replace the overview's total
// and upstream's number tiles, and the breakdown table is left out (team-apps-usage.css); runs stay in Settings →
// Spending.
import { useMemo } from "react";

import { SettingsLook, SIMPLE_CARD } from "@/components/SettingsPrimitives";
import { usageGroupLabel } from "@/components/UsageSection";
import { UsageInsightsPanel, type InsightMetric } from "@/components/usage/UsageInsights";
import { localPeriodRange, type UsagePeriod } from "@/lib/usage-trace";

export function SpendingDetail({ period, metric, version }: { period: UsagePeriod; metric: InsightMetric; version: number }) {
  const range = useMemo(() => localPeriodRange(period), [period]);
  return (
    <SettingsLook.Provider value={true}>
      <div data-settings-look="simple" data-growth99="usage-spending" className="g99-usage-spending">
        <UsageInsightsPanel range={range} version={version} metric={metric} groupLabel={usageGroupLabel} card={SIMPLE_CARD} />
      </div>
    </SettingsLook.Provider>
  );
}
