// Growth99 customization: the department and bot the Version 1 Automations page shows, shared by its header, its rows
// and its calendar.
import { useSyncExternalStore } from "react";

import { type Automation } from "@/lib/automations";
import { botInDepartment } from "@/lib/department-filter";
import type { Bot } from "@/state/store";

export const ALL = "all";

export interface AutomationsFilter {
  department: string;
  botId: string;
}

let filter: AutomationsFilter = { department: ALL, botId: ALL };
const listeners = new Set<() => void>();

export function setAutomationsFilter(next: Partial<AutomationsFilter>): void {
  const merged = { ...filter, ...next };
  if (merged.department === filter.department && merged.botId === filter.botId) return;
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
export const pauseAllList = ({ department, botId }: AutomationsFilter): string => JSON.stringify([department, botId]);

export function botPasses(bot: Pick<Bot, "id" | "section"> | undefined, { department, botId }: AutomationsFilter): boolean {
  if (botId !== ALL) return bot?.id === botId;
  return department === ALL || botInDepartment(bot, department);
}

export function filterAutomations<T extends Pick<Automation, "botId">>(automations: readonly T[], bots: readonly Pick<Bot, "id" | "section">[], current: AutomationsFilter): T[] {
  return automations.filter((automation) => botPasses(bots.find((bot) => bot.id === automation.botId), current));
}

let forgetHandler: ((id: string) => void) | null = null;

/** The header owns "Pause all"'s memory; a switch flipped by hand in a row hands that automation back to the person. */
export function onForgetPausedByAll(handler: (id: string) => void): () => void {
  forgetHandler = handler;
  return () => { if (forgetHandler === handler) forgetHandler = null; };
}

export const forgetPausedByAll = (id: string): void => forgetHandler?.(id);
