import type { HandoffView } from "../../server/coordinator.ts";
import type { BotMessageRouteDeps } from "../../server/routes/bot-messages.ts";
import type { Message, Store } from "../../server/store.ts";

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

type ReportStore = Pick<Store, "messagesFor" | "patchMessage" | "taskByThread">;

export function reconcileSkillCopy(store: ReportStore, threadId: string, copy: Message): void {
  const line = copy.automation;
  const card = copy.card;
  const request = card?.skillRequest;
  if (!line?.copyOf || !request || !card?.requestId || copy.kind !== "options" || card.answered === "allow") return;
  if (line.executionThreadId !== request.threadId || request.threadId === threadId ||
      !store.taskByThread(request.botId, threadId) || !store.taskByThread(request.botId, request.threadId)) return;
  const original = store.messagesFor(request.threadId).find(message => message.id === line.copyOf);
  const source = original?.card;
  const skill = source?.skillRequest;
  if (!skill || original?.automation || source?.answered !== "deny" || !source.dismissed ||
      source.requestId !== card.requestId || skill.requestId !== request.requestId ||
      skill.botId !== request.botId || skill.threadId !== request.threadId || skill.stagedId !== request.stagedId) return;
  if (!line.needsYou && card.answered === "deny" && card.dismissed && !card.held) return;
  const { needsYou: _settled, ...automation } = line;
  store.patchMessage(threadId, copy.id, { automation, card: { ...card, answered: "deny", dismissed: true, held: undefined } });
}

type ResolveSkill = BotMessageRouteDeps["resolveSkillRequest"];

export function resolveReportedSkill(store: ReportStore, selected: string, resolve: ResolveSkill, args: Parameters<ResolveSkill>[0]) {
  const result = resolve(args);
  if (selected !== args.threadId && "outcome" in result && result.outcome === "rejected") {
    for (const copy of store.messagesFor(selected)) {
      if (copy.card?.requestId === args.requestId && copy.automation?.executionThreadId === args.threadId) {
        reconcileSkillCopy(store, selected, copy);
      }
    }
  }
  return result;
}
