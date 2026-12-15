// Growth99 customization: the department, bot, kind and search words the V6 Automations page shows, shared by its
// header, its list and its calendar.
import { useSyncExternalStore } from "react";

import { type Automation } from "@/lib/automations";
import { botInDepartment } from "@/lib/department-filter";
import type { Bot } from "@/state/store";

export const ALL = "all";

export type AutomationsKind = typeof ALL | "scheduled" | "triggered" | "attention";

export interface AutomationsFilter {
  department: string;
  botId: string;
  kind: AutomationsKind;
  query: string;
}

let filter: AutomationsFilter = { department: ALL, botId: ALL, kind: ALL, query: "" };
const listeners = new Set<() => void>();

export function setAutomationsFilter(next: Partial<AutomationsFilter>): void {
  const merged = { ...filter, ...next };
  if (merged.department === filter.department && merged.botId === filter.botId && merged.kind === filter.kind && merged.query === filter.query) return;
  filter = merged;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAutomationsFilter(): AutomationsFilter {
  return useSyncExternalStore(subscribe, () => filter, () => filter);
}

/** The pause-all memory key upstream's page uses for the same list, so "Resume all" turns back on the same ones. */
export const pauseAllList = ({ department, botId }: Pick<AutomationsFilter, "department" | "botId">): string => JSON.stringify([department, botId]);

export function botPasses(bot: Pick<Bot, "id" | "section"> | undefined, { department, botId }: Pick<AutomationsFilter, "department" | "botId">): boolean {
  if (botId !== ALL) return bot?.id === botId;
  return department === ALL || botInDepartment(bot, department);
}

export function filterAutomations<T extends Pick<Automation, "botId">>(automations: readonly T[], bots: readonly Pick<Bot, "id" | "section">[], current: Pick<AutomationsFilter, "department" | "botId">): T[] {
  if (current.department === ALL && current.botId === ALL) return [...automations];
  const byId = new Map(bots.map(bot => [bot.id, bot]));
  return automations.filter(automation => botPasses(byId.get(automation.botId), current));
}
