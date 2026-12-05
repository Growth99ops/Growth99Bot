import { useMemo } from "react";

import { FixButton } from "@/components/automations/parts";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import type { BotFace } from "@/components/SidebarBotActivity";
import { useAppTriggers } from "@/lib/app-triggers";
import { automationsFrom, automationStatus, latestRun, type Automation, type AutomationStatus } from "@/lib/automations";
import { closeInbox } from "@/state/inbox";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome } from "./home-state";
import { Face } from "./QuickAsk";

export interface StuckAutomation { automation: Automation; status: AutomationStatus }

const lastProblemAt = (automation: Automation): number => {
  const run = latestRun(automation);
  return run?.finishedAt ?? run?.startedAt ?? run?.createdAt ?? 0;
};

const sameBotIds = (a: readonly { id: string }[], b: readonly { id: string }[]) => a.length === b.length && a.every((bot, i) => bot.id === b[i]!.id);

/** The automations whose status is Needs you, as the Automations page words it, the latest trouble first. */
export function useStuckAutomations(): StuckAutomation[] {
  const appTriggers = useAppTriggers();
  const bots = useStoreSelector((state) => state.bots, sameBotIds);
  const routines = useStoreSelector((state) => state.routines);
  const webhooks = useStoreSelector((state) => state.webhooks);
  const runs = useStoreSelector((state) => state.routineRuns);
  return useMemo(() => automationsFrom({ routines, webhooks, appTriggers: appTriggers.triggers, runs, bots })
    .map((automation) => ({ automation, status: automationStatus(automation) }))
    .filter(({ status }) => status.state === "needs-you")
    .sort((a, b) => lastProblemAt(b.automation) - lastProblemAt(a.automation)), [routines, webhooks, appTriggers.triggers, runs, bots]);
}

/** The design's short reason: "It didn't finish the last 4 times." reads "Didn’t finish the last 4 times". */
export function shortReason(reason: string): string {
  const bare = reason.trim().replace(/\.$/, "").replace(/^It(?:'s|’s)?\s+/, "");
  return (bare.charAt(0).toUpperCase() + bare.slice(1)).replace(/'/g, "’");
}

/** "Today 7:49 PM", "Yesterday 9:00 AM" or "Nov 29, 9:00 AM". */
export function dayAndTime(at: number, now = Date.now()): string {
  if (!at) return "";
  const date = new Date(at);
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  if (at >= day.getTime()) return `Today ${time}`;
  if (at >= day.getTime() - 86_400_000) return `Yesterday ${time}`;
  return `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

export function NoFace() {
  return <span className="g99-home-face" aria-hidden="true" />;
}

export function StuckAutomationRow({ item, face, botName, actions, showTime = false }: {
  item: StuckAutomation; face: BotFace | undefined; botName?: string; actions: ReturnType<typeof useAllAutomationActions>; showTime?: boolean;
}) {
  const dispatch = useStoreDispatch();
  const reason = item.status.state === "needs-you" ? shortReason(item.status.reason ?? "") : "";
  const fix = item.status.state === "needs-you" ? item.status.fix : undefined;
  const leaves = fix !== undefined && fix !== "run" && fix !== "usage";
  const leave = () => { closeHome(); closeInbox(); };
  const at = lastProblemAt(item.automation);
  return (
    <div className="g99-home-row" data-g99-stuck={item.automation.id}>
      <span className="g99-face-ring" data-tone="needs-you">{face ? <Face bot={face} size={34} /> : <NoFace />}</span>
      <div className="g99-home-row-text">
        <span className="g99-home-row-title">{item.automation.name}</span>
        <span className="g99-home-row-line">
          {reason}
          {botName && <> · {botName}</>}
        </span>
      </div>
      {showTime && at > 0 && <time className="g99-home-row-time" dateTime={new Date(at).toISOString()}>{dayAndTime(at)}</time>}
      <span className="g99-home-fix" data-fix={fix} onClickCapture={leaves ? leave : undefined}>
        <FixButton automation={item.automation} status={item.status} actions={actions}
          onEdit={() => { leave(); dispatch({ type: "showRoutines" }); }} />
      </span>
    </div>
  );
}
