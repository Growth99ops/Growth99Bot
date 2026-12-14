import type { Action, AppState } from "../../src/state/store";

export function reflectSkillDecline(
  state: Pick<AppState, "bots" | "groups">,
  action: Extract<Action, { type: "decideRequest" }>,
  response: { ok?: boolean; outcome?: string } | null | undefined,
  dispatch: (action: Action) => void,
): void {
  if (action.behavior !== "deny" || !response?.ok || response.outcome !== "rejected") return;
  const { threadId, requestId } = action;
  const group = state.groups.find(g => g.threadId === threadId);
  const bot = state.bots.find(b => b.threadId === threadId);
  const message = (group ?? bot)?.messages.find(m => m.card?.requestId === requestId);
  const card = message?.card;
  if (!message || !card?.skillRequest || card.answered || card.dismissed || card.expired) return;
  dispatch({ type: "dismissCard", botId: bot?.id ?? card.skillRequest.botId, groupId: group?.id, threadId, messageId: message.id });
}
