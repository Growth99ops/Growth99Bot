// Growth99 customization: who may sign in to a shared MCP server: from a chat's Sign in card, or from its Sign in button in
// Apps → MCP servers. Upstream lets only admins, so members and department admins read "Only an admin of this
// installation can sign in to …" on a card and "forbidden: this session lacks the admin scope" in Apps. On a self-hosted
// server anyone signed in with an email address may now sign in; viewers stay refused by the view-only gate, and adding,
// changing, removing or signing out a server stays admins'.
import type { RequestAuth } from "../../../server/request-auth.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { userError } from "../../../server/user-errors.ts";

let membersMaySignIn = false;

/** Off on a Team Cloud, which keeps upstream's rule: each person signs in to their own servers there. */
export function letMembersSignInFromMcpCards(on: boolean): void {
  membersMaySignIn = on;
}

/** Whether the Apps sign-in route's CLIENT_ALLOW row is on (server/request-auth.ts). */
export function membersSignInToMcp(): boolean {
  return membersMaySignIn;
}

/** Security invariant: the sign-in a shared server gets is every bot's, so it is tied to a person with an email address.
 * People who signed in with a pairing code have none and keep upstream's refusal. */
export function memberSignsInFromMcpCard(auth: RequestAuth): boolean {
  return membersMaySignIn && auth.kind === "session" && Boolean(auth.session.email);
}

/** Matches upstream's own sign-in routes in server/routes/mcp-servers.ts: start, follow, finish by pasted address, cancel. */
export const MCP_PANEL_SIGN_IN = /^\/api\/mcp\/servers\/[a-z][a-z0-9_-]{0,31}\/sign-in(?:\/[0-9a-f-]{36})?$/;

/** Lets a member's Apps → MCP servers sign-in through to upstream's route (its CLIENT_ALLOW row opens it to client sessions
 * while `membersSignInToMcp`); anyone else who is not an admin gets upstream's own refusal. */
export function createMcpPanelSignInGate(): RouteHandler {
  return async (ctx) => {
    if (!MCP_PANEL_SIGN_IN.test(ctx.path) || ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    if (memberSignsInFromMcpCard(ctx.auth)) return PASS;
    ctx.json(ctx.res, 403, userError("serverError.auth.lacksScope", { scope: "admin" }));
  };
}
