// Growth99 customization: on a self-hosted server a member types a secret into a card the bot showed for their own
// request, and it is kept as theirs alone (readers.ts cardTurn). Upstream lets only an admin answer a card in a
// conversation that names no person, which is every conversation off a Team Cloud. Security invariants: a member answers
// only a card asked for their own line, never another person's; a mailbox card stays an admin's, since a connected mailbox
// serves every bot; admins and Clouds keep upstream's rule unchanged.
import type { Message } from "../../../server/store.ts";
import { linePersonKey } from "../../../server/host/thread-person.ts";
import type { SecretCardRouteDeps } from "../../../server/routes/secret-cards.ts";
import type { RouteHandler } from "../../../server/routes/pass.ts";
import { cardAnswer, memberVaultPerson } from "./person.ts";

const CARD_PATH = /^\/api\/bots\/[\w-]+\/secret-cards\/([\w-]+)\/[\w-]+$/;

export interface MemberSecretCardOptions {
  on: boolean;
  /** The conversation as it shows now (the store's active path). */
  messages(threadId: string): readonly Message[];
}

/** Whose own line the secret card answers: the last person's line before it. */
export function secretCardRequester(thread: readonly Message[], messageId: string): string | undefined {
  const index = thread.findIndex((message) => message.id === messageId);
  if (index < 0) return undefined;
  return linePersonKey(thread.slice(0, index).findLast((message) => message.role === "user"));
}

export function withMemberSecretCards(create: (deps: SecretCardRouteDeps) => RouteHandler, deps: SecretCardRouteDeps,
  options: MemberSecretCardOptions): RouteHandler {
  if (!options.on) return create(deps);
  const routes = create({
    ...deps,
    answerContext(auth, botId, threadId) {
      const context = deps.answerContext(auth, botId, threadId);
      const answer = cardAnswer.getStore();
      if (context.owner || !context.shared || context.personalCloud || !answer || !memberVaultPerson(auth)) return context;
      const thread = options.messages(threadId);
      if (thread.find((message) => message.id === answer.messageId)?.secret?.delivery === "email") return context;
      const requester = secretCardRequester(thread, answer.messageId);
      return requester ? { ...context, owner: requester } : context;
    },
  });
  return (ctx) => {
    const card = CARD_PATH.exec(ctx.path);
    return card ? cardAnswer.run({ auth: ctx.auth, messageId: card[1]! }, () => routes(ctx)) : routes(ctx);
  };
}
