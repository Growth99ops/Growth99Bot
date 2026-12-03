// Growth99 customization: members add AI accounts that everyone on the server can use (Settings → AI). Upstream's
// CLIENT_ALLOW lets them create Claude, ChatGPT and Antigravity accounts and sign them in; removing, signing out,
// renaming and every other change stay admins' (not allowed for members at all). This gate also stops a member from
// signing in again over an account that is already signed in, so nobody takes over an account another person connected.
import { PASS, type RouteHandler } from "../../server/routes/pass.ts";

const SIGN_IN = /^\/api\/instances\/([\w.-]+)\/auth\/(?:start|complete)$/;
export const SIGNED_IN_ERROR = "This account is already signed in. Only an admin can sign it in again or remove it.";

export function createMemberAccountsGate(signedIn: (instanceId: string) => boolean): RouteHandler {
  return async (ctx) => {
    if (ctx.method !== "POST" || ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    const match = SIGN_IN.exec(ctx.path);
    if (!match || !signedIn(match[1]!)) return PASS;
    ctx.req.resume();
    return ctx.json(ctx.res, 403, { error: SIGNED_IN_ERROR });
  };
}
