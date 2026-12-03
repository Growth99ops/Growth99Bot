// Growth99 customization: in a chat's history an automation is one read-only line ("Automation ran — Done ✓ — View
// run"), never live Pause, Edit or Undo buttons. Those live on the Automations page, which "View" opens. Other skins keep
// upstream's cards.
import type { ComponentType, ReactNode } from "react";

import { automationFor, cardAutomation, clock, type Automation } from "@/lib/automations";
import { useAppTriggers } from "@/lib/app-triggers";
import type { OptionCardData, Message } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { AutomationLine, RoutineRunCardData } from "../../../../shared/routine-run";
import { fixStateLabel, useAutomationFix } from "./automation-fix";
import { Icon } from "./icons";
import { useGrowth99Look } from "./look";

type RunStatus = RoutineRunCardData["status"];

export const RUN_RESULT: Record<RunStatus, string> = {
  queued: "Waiting to start",
  running: "Working…",
  waiting: "Waiting for you",
  completed: "Done ✓",
  failed: "Failed ✗",
  cancelled: "Stopped",
  missed: "Missed ✗",
};

/** "Automation ran — Done ✓", "Automation is working — Working…". */
export function runLineText(status: RunStatus, deferred = false): { lead: string; result: string } {
  if (status === "running" || status === "queued") return { lead: "Automation is working", result: deferred ? "Waiting to start" : RUN_RESULT[status] };
  if (status === "waiting") return { lead: "Automation is waiting", result: RUN_RESULT.waiting };
  return { lead: "Automation ran", result: RUN_RESULT[status] };
}

function Line({ tone, lead, name, result, action, onAction }: { tone: string; lead: string; name: string; result: string; action: string; onAction?: () => void }) {
  return (
    <div className="g99-chat-auto" data-g99-chat-automation="" data-tone={tone}>
      <Icon name="clock" size={14} />
      <span className="g99-chat-auto-text">
        <span>{lead}</span>
        <strong dir="auto" title={name}>{name}</strong>
        <span className="g99-chat-auto-result">{result}</span>
      </span>
      {onAction && <button type="button" onClick={onAction} aria-label={`${action}: ${name}`}>{action}</button>}
    </div>
  );
}

export function Growth99RunCard({ upstream: Upstream, ...props }: { message: Message; onOpen?: () => void; upstream: ComponentType<{ message: Message; onOpen?: () => void }> }) {
  const growth99 = useGrowth99Look();
  const run = props.message.routineRun;
  if (!growth99 || !run) return <Upstream {...props} />;
  const { lead, result } = runLineText(run.status, run.status === "queued" && run.deferredAt != null);
  const tone = run.status === "failed" || run.status === "missed" ? "danger" : run.status === "waiting" ? "warning" : run.status === "completed" ? "success" : "neutral";
  return <Line tone={tone} lead={lead} name={run.routineName} result={result} action="View run" onAction={props.onOpen} />;
}

export function Growth99TriggerCard({ upstream: Upstream, ...props }: { card: OptionCardData; threadId?: string; upstream: ComponentType<{ card: OptionCardData; threadId?: string }> }) {
  const growth99 = useGrowth99Look();
  if (!growth99) return <Upstream {...props} />;
  return <TriggerLine card={props.card} />;
}

function TriggerLine({ card }: { card: OptionCardData }) {
  const dispatch = useStoreDispatch();
  const appTriggers = useAppTriggers();
  const ref = cardAutomation(card);
  const { routines, webhooks, runs, botIds } = useStoreSelector((s) => ({ routines: s.routines, webhooks: s.webhooks, runs: s.routineRuns, botIds: s.bots.map((bot) => bot.id).join(",") }), sameFields);
  const automation = ref && automationFor(ref, { routines, webhooks, appTriggers: appTriggers.triggers, runs, bots: botIds.split(",").map((id) => ({ id })) });
  const fallback = card.routineRequest?.undo?.name ?? card.webhookRequest?.undo?.name ?? card.appTriggerRequest?.undo?.name ?? card.title;
  if (!ref) return null;
  if (card.undone || !automation) return <Line tone="neutral" lead={card.undone ? "Automation removed" : "Automation"} name={fallback} result={card.undone ? "" : "No longer here"} action="" />;
  return <TriggerState automation={automation} open={() => dispatch({ type: "showRoutines", view: "list", routineId: automation.id })} />;
}

function TriggerState({ automation, open }: { automation: Automation; open: () => void }) {
  const fix = useAutomationFix(automation);
  const result = fix ? fixStateLabel(fix) : automation.enabled ? "On" : "Paused";
  return <Line tone={fix && !fix.fixed ? "warning" : "neutral"} lead="Automation set up" name={automation.name.trim() || "Automation"} result={result} action="View" onAction={open} />;
}

/** Above a line an automation wrote in a chat: "Automation ran — Inbox sweep — Failed ✗ — 9:02 AM — View run". undefined:
 * upstream's caption (another skin). */
export function useGrowth99Caption(line: AutomationLine, asking: boolean, open: (() => void) | undefined): ReactNode | undefined {
  const growth99 = useGrowth99Look();
  if (!growth99) return undefined;
  const result = line.partial ? "Partly done" : line.failed ? RUN_RESULT.failed : asking ? RUN_RESULT.waiting : RUN_RESULT.completed;
  const tone = line.partial || asking ? "warning" : line.failed ? "danger" : "success";
  return (
    <div data-automation-caption={line.runId} className="g99-chat-auto-caption">
      <Line tone={tone} lead="Automation ran" name={line.name} result={`${result} · ${clock(line.scheduledFor)}`} action="View run" onAction={open} />
    </div>
  );
}
