// Growth99 customization: the one button a "fix" item in Needs you offers. An automation's is the Automations page's
// own fix (Pick a working model, Sign in again, Add credit, then Resume); one with no such fix opens the automation.
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { automationFor, type Automation } from "@/lib/automations";
import type { Action } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useAutomationFix, type AutomationFix } from "../screens/automations/automation-fix";
import { AutomationFixButton } from "../screens/automations/AutomationFixButton";
import type { NeedsYouItem } from "./use-needs-you";

export interface Fix { label: string; action: Action }

export function fixOf(item: NeedsYouItem): Fix | null {
  if (item.kind !== "fix") return null;
  if (item.automationId) return { label: "Open automation", action: { type: "showRoutines", routineId: item.automationId, ...(item.botId ? { botId: item.botId } : {}) } };
  if (item.id.startsWith("fix:signed-out:")) return { label: "Sign in again", action: { type: "toggleAppSettings", open: true, section: "engines" } };
  if (item.id.startsWith("fix:usage-limit:") || item.id === "fix:out-of-credit") return { label: "See usage", action: { type: "toggleAppSettings", open: true, section: "usage" } };
  if (item.id.startsWith("fix:connection:")) return { label: "Connect again", action: { type: "togglePlugins", open: true, surface: "apps" } };
  return null;
}

/** `leave` runs first, so the page the button opens is not covered by the one it was pressed on. */
export function FixAction({ item, leave, className }: { item: NeedsYouItem; leave(): void; className?: string }) {
  const automationId = item.kind === "fix" ? item.automationId : undefined;
  return automationId ? <AutomationItemFix item={item} automationId={automationId} leave={leave} className={className} /> : <PlainFix item={item} leave={leave} className={className} />;
}

function AutomationItemFix({ item, automationId, leave, className }: { item: NeedsYouItem; automationId: string; leave(): void; className?: string }) {
  const { routines, runs } = useStoreSelector((s) => ({ routines: s.routines, runs: s.routineRuns }), sameFields);
  const automation = automationFor({ kind: "schedule", id: automationId }, { routines, webhooks: [], runs });
  return automation ? <ScheduleFix automation={automation} item={item} leave={leave} className={className} /> : <PlainFix item={item} leave={leave} className={className} />;
}

function ScheduleFix({ automation, item, leave, className }: { automation: Automation; item: NeedsYouItem; leave(): void; className?: string }) {
  const fix: AutomationFix | null = useAutomationFix(automation);
  const actions = useAllAutomationActions();
  if (!fix) return <PlainFix item={item} leave={leave} className={className} />;
  return <AutomationFixButton automation={automation} fix={fix} actions={actions} onLeave={leave} className={className ? `g99-auto-fix-button ${className}` : undefined} />;
}

function PlainFix({ item, leave, className }: { item: NeedsYouItem; leave(): void; className?: string }) {
  const dispatch = useStoreDispatch();
  const fix = fixOf(item);
  if (!fix) return null;
  return <button type="button" className={className} onClick={() => { leave(); dispatch(fix.action); }}>{fix.label}</button>;
}
