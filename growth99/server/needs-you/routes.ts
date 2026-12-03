// Growth99 customization: GET /api/growth99/needs-you, everything that needs the signed-in person, as they may see it.
import type { InboxView } from "../../../shared/inbox.ts";
import type { NeedsYouItem as UpstreamItem } from "../../../shared/today.ts";
import type { RoutineRun } from "../../../shared/routines.ts";
import { routineVisible, type VisibleSet } from "../../../server/bot-visibility.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import { NEEDS_YOU_PATH, type NeedsYouItem } from "../../shared/needs-you.ts";
import { automationTroubles, type AutomationLike } from "./automations.ts";
import { buildNeedsYou } from "./build.ts";

const RUNS_WINDOW_MS = 30 * 24 * 60 * 60_000;

export interface NeedsYouDeps {
  routines(): { listRoutines(): readonly (AutomationLike & { groupId?: string })[]; listRuns(from?: number): readonly RoutineRun[] } | null;
  webhooks(): { list(): readonly AutomationLike[] } | null;
  visibleFor(auth: RequestAuth): VisibleSet;
  botName(botId: string): string | undefined;
}

export type ExtraNeedsYou = (visible: (botId: string) => boolean) => readonly NeedsYouItem[];

const extras = new Set<ExtraNeedsYou>();

/** Lets another Growth99 feature add items, for example an automation it paused until someone fixes it. */
export function addNeedsYouSource(source: ExtraNeedsYou): () => void {
  extras.add(source);
  return () => { extras.delete(source); };
}

/** What one of upstream's own GET routes answers this request's person, read through the same routes table, so its
 * visibility and Team Cloud rules apply unchanged. */
async function upstreamAnswer<T>(routes: readonly RouteHandler[], self: RouteHandler, ctx: RouteContext, path: string): Promise<T | null> {
  let answer: { status: number; body: unknown } | null = null;
  const sub: RouteContext = { ...ctx, path, method: "GET", url: new URL(path, ctx.url), json: (_res, status, body) => { answer = { status, body }; } };
  for (const route of routes) {
    if (route === self) continue;
    const out = await route(sub);
    if (answer || out !== PASS) break;
  }
  const got = answer as { status: number; body: unknown } | null;
  return got && got.status === 200 ? got.body as T : null;
}

export function createNeedsYouRoutes(routes: readonly RouteHandler[], deps: NeedsYouDeps, now = () => Date.now()): RouteHandler {
  const handler: RouteHandler = async (ctx) => {
    if (ctx.path !== NEEDS_YOU_PATH) return PASS;
    if (ctx.method !== "GET") return ctx.json(ctx.res, 405, { error: "method not allowed" });
    const [inbox, upstream] = await Promise.all([
      upstreamAnswer<InboxView>(routes, handler, ctx, "/api/inbox"),
      upstreamAnswer<{ items?: UpstreamItem[] }>(routes, handler, ctx, "/api/needs-you"),
    ]);
    const visible = deps.visibleFor(ctx.auth);
    const routines = deps.routines();
    const automations = [...(routines?.listRoutines() ?? []), ...(deps.webhooks()?.list() ?? [])].filter((automation) => routineVisible(automation, visible));
    const runs = routines?.listRuns(now() - RUNS_WINDOW_MS) ?? [];
    const report = buildNeedsYou({
      inbox: inbox && Array.isArray(inbox.rows) ? inbox : null,
      upstream: Array.isArray(upstream?.items) ? upstream.items : [],
      automations: automationTroubles(automations, runs),
      extra: [...extras].flatMap((source) => source((botId) => visible.bot(botId))),
      botName: (botId) => (visible.bot(botId) ? deps.botName(botId) : undefined),
    });
    return ctx.json(ctx.res, 200, report);
  };
  return handler;
}
