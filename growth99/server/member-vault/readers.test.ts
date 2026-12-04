import { describe, expect, it } from "vitest";

import { personKey } from "../../../server/person-key.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";
import type { SessionRecord } from "../../../server/sessions.ts";
import { TEAM_READER } from "../../../server/vault-store.ts";
import { cardAnswer } from "./person.ts";
import { withMemberVault } from "./readers.ts";

const session = (scopes: Array<"admin" | "client">, email?: string): RequestAuth => ({
  kind: "session", via: "bearer", scopes, session: { id: "s1", ...(email ? { email } : {}) } as SessionRecord,
});
const ANA = session(["client"], "Ana@Example.test");
const BOSS = session(["admin", "client"], "boss@example.test");
const PHONE = session(["client"]);
const ANA_KEY = personKey({ id: "", email: "ana@example.test" });
const upstream = { turn: () => TEAM_READER, viewer: (auth: RequestAuth) => ({ person: null, team: auth.scopes.includes("admin") }) };

describe("members' own Vault readers", () => {
  const readers = withMemberVault(upstream, { on: true, asker: (threadId) => (threadId === "ana-asked" ? ANA_KEY : null) });

  it("shows a member only their own, keyed by their address, and an admin what upstream shows", () => {
    expect(readers.viewer(ANA)).toEqual({ person: ANA_KEY, team: false });
    expect(readers.viewer(BOSS)).toEqual({ person: null, team: true });
    expect(readers.viewer(PHONE)).toEqual({ person: null, team: false });
  });

  it("lets a turn read the asker's own beside the server's, and no one's own when no person asked", () => {
    expect(readers.turn("ana-asked")).toEqual({ person: ANA_KEY, team: true });
    expect(readers.turn("routine")).toEqual({ person: null, team: true });
  });

  it("keeps a member's card answer as theirs alone, and an admin's as the server's", () => {
    expect(cardAnswer.run({ auth: ANA, messageId: "m" }, () => readers.cardTurn("routine"))).toEqual({ person: ANA_KEY, team: false });
    expect(cardAnswer.run({ auth: BOSS, messageId: "m" }, () => readers.cardTurn("ana-asked"))).toEqual(TEAM_READER);
    expect(cardAnswer.run({ auth: PHONE, messageId: "m" }, () => readers.cardTurn("ana-asked"))).toEqual(TEAM_READER);
    expect(readers.cardTurn("ana-asked")).toEqual({ person: ANA_KEY, team: true });
  });

  it("leaves a Cloud's readers as upstream has them", () => {
    const cloud = withMemberVault(upstream, { on: false, asker: () => ANA_KEY });
    expect(cloud.turn("ana-asked")).toBe(TEAM_READER);
    expect(cloud.viewer(ANA)).toEqual({ person: null, team: false });
    expect(cardAnswer.run({ auth: ANA, messageId: "m" }, () => cloud.cardTurn("x"))).toBe(TEAM_READER);
  });
});
