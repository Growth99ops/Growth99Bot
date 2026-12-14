// Growth99 customization: view-only people. Runs first in the routes table: a viewer's session may read everything its
// visibility allows (bots, threads, files, usage) but every change is refused, except the few writes that only record
// what that person has seen or end their own session.
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { HiddenGroupChats } from "./policy.ts";

export const ME_PATH = "/api/growth99/me";
export const VIEW_ONLY_ERROR = "You have view-only access on this server. Ask an admin for member access to chat or change things.";
export const GROUP_CHATS_OFF_ERROR = "Group chats are turned off on this server.";
const OPEN_DEFAULT_GROUP = "/api/groups/default";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Writes that change nothing but this person's own read marks, presence or session. */
const OWN_MARKS: readonly RegExp[] = [
  /^\/api\/growth99\/organizations\/select$/,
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

export interface ViewerGateOptions {
  groupChats?(): HiddenGroupChats;
  /** More of what every signed-in person's app reads once at start, beside viewOnly. */
  appInfo?(ctx: RouteContext): Record<string, unknown>;
}

/** Answers what the app asks once at start (whether this person may only look, which group chats it hides, …), then
 * refuses a viewer's writes. */
export function createViewerGate(viewer: (email: string | undefined) => boolean, options: ViewerGateOptions = {}): RouteHandler {
  const groupChats = () => options.groupChats?.() ?? { all: false, departments: [] };
  return async (ctx) => {
    if (ctx.path === ME_PATH && ctx.method === "GET") {
      return ctx.json(ctx.res, 200, { ...options.appInfo?.(ctx), admin: isAdmin(ctx), viewOnly: !isAdmin(ctx) && viewer(sessionEmail(ctx)), hiddenGroupChats: groupChats() });
    }
    if (ctx.path === OPEN_DEFAULT_GROUP && ctx.method === "POST" && groupChats().all) {
      ctx.req.resume();
      return ctx.json(ctx.res, 403, { error: GROUP_CHATS_OFF_ERROR });
    }
    if (ctx.auth.kind !== "session" || isAdmin(ctx) || !viewOnlyRefusal(ctx.method, ctx.path)) return PASS;
    if (!viewer(sessionEmail(ctx))) return PASS;
    ctx.req.resume();
    return ctx.json(ctx.res, 403, { error: VIEW_ONLY_ERROR });
  };
}
