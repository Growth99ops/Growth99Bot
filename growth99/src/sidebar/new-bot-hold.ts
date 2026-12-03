// Growth99 customization: the hold upstream's store calls for every New bot (owner QA M-14). It imports only a type, so the
// store's own module stays free of the form and of the creation code, which load with the bot list.
import type { Action } from "@/state/store";

export type NewBotAction = Extract<Action, { type: "newBot" }>;

let host: ((action: NewBotAction) => void) | null = null;

/** The form that asks first; null while none is on screen, and New bot then works as upstream's. */
export function setNewBotHost(next: ((action: NewBotAction) => void) | null): void {
  host = next;
}

/** Called by upstream's store for every New bot: true when the form took it, so upstream makes nothing. */
export function growth99HoldsNewBot(action: NewBotAction): boolean {
  if (!host) return false;
  host(action);
  return true;
}
