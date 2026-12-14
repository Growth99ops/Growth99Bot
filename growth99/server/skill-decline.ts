import type { HandoffView } from "../../server/coordinator.ts";
import type { Store } from "../../server/store.ts";

export function detachedSkillDecline(
  store: Pick<Store, "messagesFor">,
  threadId: string,
  requestId: string,
  active: readonly HandoffView[],
): boolean {
  const message = store.messagesFor(threadId).find(m => m.card?.requestId === requestId);
  const card = message?.card;
  const request = card?.skillRequest;
  if (!message || !request || request.allBots || request.teammates || card?.answered !== "deny" || !card.dismissed) return false;
  if (request.action !== "create" && request.action !== "update") return false;
  // An in-flight turn can still park on a card it has just posted.
  return !active.some(node => node.threadId === threadId &&
    (node.cards?.includes(message.id) || (node.botId === request.botId && node.createdAt <= message.at)));
}
