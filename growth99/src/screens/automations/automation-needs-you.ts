// Growth99 customization: the one Needs you list (growth99/src/needs-you) as the Automations page reads it: read again
// when an automation or one of its runs changes, never at another bot's turn, so the page does not redraw then.
import { useEffect } from "react";

import { refreshNeedsYou, useNeedsYouSnapshot, type NeedsYouItem } from "../../needs-you/use-needs-you";
import { useStoreSelector } from "@/state/store-select";

/** The automations the one Needs you list names. */
export const needingYou = (items: readonly NeedsYouItem[]): ReadonlySet<string> =>
  new Set(items.flatMap((item) => item.kind === "fix" && item.automationId ? [item.automationId] : []));

export function useAutomationsNeedingYou(): ReadonlySet<string> {
  const key = useStoreSelector((s) => `${(s.routines ?? []).map((routine) => `${routine.id}:${routine.enabled ? 1 : 0}:${routine.updatedAt}`).join(",")}|${(s.routineRuns ?? []).map((run) => `${run.id}:${run.status}`).join(",")}`);
  useEffect(() => { void refreshNeedsYou(); }, [key]);
  return needingYou(useNeedsYouSnapshot().items);
}
