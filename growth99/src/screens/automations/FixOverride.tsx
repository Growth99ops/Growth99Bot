// Growth99 customization: under the Growth99 look, upstream's fix button (the side panel, the phone list) offers the
// one fix this automation needs, and never "Run now" as a fix for a failure that passes by itself.
import type { ReactNode } from "react";

import type { AutomationActions } from "@/components/automations/app-actions";
import type { Automation, AutomationStatus } from "@/lib/automations";
import { fixStateLabel, useAutomationFix } from "./automation-fix";
import { AutomationFixButton } from "./AutomationFixButton";
import { upstreamTestRun, useGrowth99Look } from "./look";

/** undefined: upstream's button as it is; anything else takes its place. */
export function useGrowth99FixButton(automation: Automation, status: AutomationStatus, actions: AutomationActions, className?: string): ReactNode | undefined {
  const growth99 = useGrowth99Look();
  const fix = useAutomationFix(automation);
  if (!growth99 || upstreamTestRun()) return undefined;
  if (fix) return (
    <>
      <span className="g99-fix-note">{fixStateLabel(fix)}: {fix.fixed ? "fixed, turn it back on when you’re ready" : fix.reason.charAt(0).toLocaleLowerCase("en-US") + fix.reason.slice(1)}</span>
      <AutomationFixButton automation={automation} fix={fix} actions={actions} className={className ? `g99-auto-fix-button ${className}` : undefined} />
    </>
  );
  if (status.state === "needs-you" && status.fix === "run") return null;
  return undefined;
}
