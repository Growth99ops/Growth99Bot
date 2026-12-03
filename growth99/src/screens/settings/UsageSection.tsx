// Growth99 customization: Settings → Usage, the one usage screen (owner QA M-4). Advanced mode adds upstream's run
// history under it; the headline spend stays the screen's own. Other skins keep upstream's Spending page.
import { AdminOnly } from "@/components/AdminOnly";
import { UsageSection as UpstreamUsage } from "@/components/UsageSection";
import { useAdvancedMode } from "@/lib/interface-mode";
import { Growth99UsagePage } from "../team-apps-usage/Growth99UsagePage";
import { useGrowth99Skin } from "../team-apps-usage/Growth99Robot";

export function UsageSection() {
  const advanced = useAdvancedMode();
  if (!useGrowth99Skin()) return <UpstreamUsage />;
  return (
    <div data-growth99="settings-usage" className="g99-settings-usage">
      <Growth99UsagePage embedded plain={!advanced} />
      {advanced && (
        <details className="g99-settings-runs">
          <summary>Every reply, one by one</summary>
          <AdminOnly><UpstreamUsage /></AdminOnly>
        </details>
      )}
    </div>
  );
}
