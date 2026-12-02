// Growth99 customization: view-only people. Runs first in the routes table: a viewer's session may read everything its
// visibility allows (bots, threads, files, usage) but every change is refused, except the few writes that only record
// what that person has seen or end their own session.
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";

export const ME_PATH = "/api/growth99/me";
export const VIEW_ONLY_ERROR = "You have view-only access on this server. Ask an admin for member access to chat or change things.";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Writes that change nothing but this person's own read marks, presence or session. */
const OWN_MARKS: readonly RegExp[] = [
  /^\/api\/auth\/(?:logout|stream-ticket)$/,
  /^\/api\/notifications\/(?:read-all|clear|[\w-]+\/read)$/,
  /^\/api\/(?:bots|groups)\/[\w-]+\/read$/,
  /^\/api\/inbox\/(?:read-all|[\w-]+\/(?:read|unread))$/,
  /^\/api\/routine-runs\/(?:seen-all|[\w-]+\/seen)$/,
  /^\/api\/presence\/(?:active|here)$/,
  /^\/api\/me\/welcome$/,
];

export function sessionEmail(ctx: Pick<RouteContext, "auth">): string | undefined {
  return ctx.auth.kind === "session" ? ctx.auth.session.email ?? undefined : undefined;
}

const isAdmin = (ctx: Pick<RouteContext, "auth">) => ctx.auth.scopes.includes("admin");

export function viewOnlyRefusal(method: string, path: string): boolean {
  return !READS.has(method) && !OWN_MARKS.some((pattern) => pattern.test(path));
}

export function createViewerGate(viewer: (email: string | undefined) => boolean): RouteHandler {
  return async (ctx) => {
    if (ctx.path === ME_PATH && ctx.method === "GET") {
      return ctx.json(ctx.res, 200, { viewOnly: !isAdmin(ctx) && viewer(sessionEmail(ctx)) });
    }
    if (ctx.auth.kind !== "session" || isAdmin(ctx) || !viewOnlyRefusal(ctx.method, ctx.path)) return PASS;
    if (!viewer(sessionEmail(ctx))) return PASS;
    ctx.req.resume();
    return ctx.json(ctx.res, 403, { error: VIEW_ONLY_ERROR });
  };
}
