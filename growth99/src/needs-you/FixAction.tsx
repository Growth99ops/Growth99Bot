// Growth99 customization: the one button a "fix" item in Needs you offers. An automation's opens that automation; the
// Automations page owns what fixing it means there.
import type { Action } from "@/state/store";
import { useStoreDispatch } from "@/state/store-select";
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
  const dispatch = useStoreDispatch();
  const fix = fixOf(item);
  if (!fix) return null;
  return <button type="button" className={className} onClick={() => { leave(); dispatch(fix.action); }}>{fix.label}</button>;
}
