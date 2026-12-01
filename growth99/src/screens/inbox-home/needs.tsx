import { useMemo } from "react";

import { FixButton } from "@/components/automations/parts";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import type { BotFace } from "@/components/SidebarBotActivity";
import { useAppTriggers } from "@/lib/app-triggers";
import { automationsFrom, automationStatus, type Automation, type AutomationStatus } from "@/lib/automations";
import { closeInbox } from "@/state/inbox";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome } from "./home-state";
import { Face } from "./QuickAsk";

export interface StuckAutomation { automation: Automation; status: AutomationStatus }

/** The automations whose status is Needs you, as the Automations page words it. */
export function useStuckAutomations(): StuckAutomation[] {
  const appTriggers = useAppTriggers();
  const bots = useStoreSelector((state) => state.bots);
  const routines = useStoreSelector((state) => state.routines);
  const webhooks = useStoreSelector((state) => state.webhooks);
  const runs = useStoreSelector((state) => state.routineRuns);
  return useMemo(() => automationsFrom({ routines, webhooks, appTriggers: appTriggers.triggers, runs, bots })
    .map((automation) => ({ automation, status: automationStatus(automation) }))
    .filter(({ status }) => status.state === "needs-you"), [routines, webhooks, appTriggers.triggers, runs, bots]);
}

export function NoFace() {
  return <span className="g99-home-face" aria-hidden="true" />;
}

export function StuckAutomationRow({ item, face, botName, actions }: {
  item: StuckAutomation; face: BotFace | undefined; botName?: string; actions: ReturnType<typeof useAllAutomationActions>;
}) {
  const dispatch = useStoreDispatch();
  const reason = item.status.state === "needs-you" ? item.status.reason : "";
  const fix = item.status.state === "needs-you" ? item.status.fix : undefined;
  const leaves = fix !== undefined && fix !== "run" && fix !== "usage";
  const leave = () => { closeHome(); closeInbox(); };
  return (
    <div className="g99-home-row" data-g99-stuck={item.automation.id}>
      {face ? <Face bot={face} size={36} /> : <NoFace />}
      <div className="g99-home-row-text">
        <span className="g99-home-row-title">{item.automation.name}</span>
        <span className="g99-home-row-line">
          <span className="g99-home-row-warn">{reason}</span>
          {botName && <> · {botName}</>}
        </span>
      </div>
      <span className="g99-home-fix" onClickCapture={leaves ? leave : undefined}>
        <FixButton automation={item.automation} status={item.status} actions={actions}
          onEdit={() => { leave(); dispatch({ type: "showRoutines" }); }} />
      </span>
    </div>
  );
}
