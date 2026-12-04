import { describe, expect, it } from "vitest";

import { personKey } from "../../../server/person-key.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";
import type { SecretAnswerContext, SecretCardRouteDeps } from "../../../server/routes/secret-cards.ts";
import type { RouteContext } from "../../../server/routes/pass.ts";
import type { SessionRecord } from "../../../server/sessions.ts";
import type { Message } from "../../../server/store.ts";
import { secretCardRequester, withMemberSecretCards } from "./secret-cards.ts";

const session = (scopes: Array<"admin" | "client">, email: string): RequestAuth => ({
  kind: "session", via: "bearer", scopes, session: { id: "s1", email } as SessionRecord,
});
const ANA = session(["client"], "ana@example.test");
const RAJ = session(["client"], "raj@example.test");
const BOSS = session(["admin", "client"], "boss@example.test");
const key = (auth: RequestAuth) => (auth.kind === "session" ? personKey(auth.session) : null);

const line = (id: string, sender?: RequestAuth): Message => ({ id, role: "user", kind: "text", text: "hi", ...(sender ? { sender: { id: key(sender)!, name: "x" } } : {}) }) as Message;
const card = (id: string, delivery: "file" | "email" = "file"): Message => ({ id, role: "bot", kind: "secret", text: "", secret: { delivery } }) as unknown as Message;
const THREAD = [line("l1", RAJ), card("raj-card"), line("l2", ANA), card("ana-card"), card("ana-mail", "email"), line("l3"), card("nobody-card")];

describe("whose secret card it is", () => {
  it("is the person whose line came last before it", () => {
    expect(secretCardRequester(THREAD, "raj-card")).toBe(key(RAJ));
    expect(secretCardRequester(THREAD, "ana-card")).toBe(key(ANA));
    expect(secretCardRequester(THREAD, "nobody-card")).toBeUndefined();
    expect(secretCardRequester(THREAD, "missing")).toBeUndefined();
  });
});

describe("members answering secret cards off a Cloud", () => {
  const unowned = (auth: RequestAuth): SecretAnswerContext => ({ personalCloud: false, shared: true, owner: null, person: key(auth) });
  function contextFor(auth: RequestAuth, messageId: string, on = true): Promise<SecretAnswerContext> {
    let seen: SecretAnswerContext | null = null;
    const route = withMemberSecretCards((deps) => async () => { seen = deps.answerContext(auth, "bot", "thread"); },
      { answerContext: (who: RequestAuth) => unowned(who) } as unknown as SecretCardRouteDeps, { on, messages: () => THREAD });
    return route({ auth, path: `/api/bots/bot/secret-cards/${messageId}/save` } as RouteContext).then(() => seen!);
  }

  it("names the member as the card's person only for a card asked for their own line", async () => {
    expect((await contextFor(ANA, "ana-card")).owner).toBe(key(ANA));
    expect((await contextFor(ANA, "raj-card")).owner).toBe(key(RAJ));
    expect((await contextFor(ANA, "nobody-card")).owner).toBeNull();
  });

  it("leaves a mailbox card, an admin and a Cloud to upstream's rule", async () => {
    expect((await contextFor(ANA, "ana-mail")).owner).toBeNull();
    expect((await contextFor(BOSS, "ana-card")).owner).toBeNull();
    expect((await contextFor(ANA, "ana-card", false)).owner).toBeNull();
  });
});
