// Growth99 customization: who may press Sign in on a chat's MCP sign-in card for a shared server. Upstream lets only
// admins, so members and department admins read "Only an admin of this installation can sign in to …" on every card a
// bot shows them. On a self-hosted server anyone signed in with an email address may now sign in from a card in a chat
// they can see; viewers stay refused by the view-only gate, and adding, changing or removing a server stays admins'.
import type { RequestAuth } from "../../../server/request-auth.ts";

let membersMaySignIn = false;

/** Off on a Team Cloud, which keeps upstream's rule: each person signs in to their own servers there. */
export function letMembersSignInFromMcpCards(on: boolean): void {
  membersMaySignIn = on;
}

/** Security invariant: the sign-in a shared server's card makes is every bot's, so it is tied to a person with an email
 * address. People who signed in with a pairing code have none and keep upstream's refusal. */
export function memberSignsInFromMcpCard(auth: RequestAuth): boolean {
  return membersMaySignIn && auth.kind === "session" && Boolean(auth.session.email);
}
