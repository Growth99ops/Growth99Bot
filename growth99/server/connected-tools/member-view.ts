// Growth99 customization: members open Connected tools and see which apps are connected and which can be. Upstream
// answers those two reads only to admins, so the panel showed "Only an admin…" on open. Connecting and removing an app
// stay admins' (upstream's rule): connected apps are shared by every bot on the server.
import type { RouteHandler } from "../../../server/routes/pass.ts";
import { PASS } from "../../../server/routes/pass.ts";

const STATUS_READS = new Set(["/api/connectors", "/api/connectors/connected"]);

interface Account { id?: unknown; alias?: unknown; status?: unknown }

/** A service's accounts without their names or ids: a member learns that an app is connected, not whose account. */
export function withoutAccountNames(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const services = Reflect.get(body, "services");
  if (!services || typeof services !== "object") return body;
  const shown = Object.fromEntries(Object.entries(services as Record<string, unknown>).map(([slug, service]) => {
    if (!service || typeof service !== "object") return [slug, service];
    const accounts = Reflect.get(service, "accounts");
    if (!Array.isArray(accounts)) return [slug, service];
    return [slug, { ...service, accounts: accounts.map((account: Account, index) => ({ id: `account-${index + 1}`, status: typeof account?.status === "string" ? account.status : "unknown" })) }];
  }));
  return { ...body, services: shown };
}

export function createConnectedToolsMemberView(): RouteHandler {
  return async (ctx) => {
    if (ctx.method !== "GET" || !STATUS_READS.has(ctx.path)) return PASS;
    if (ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    const json = ctx.json;
    ctx.json = (res, status, body) => json(res, status, withoutAccountNames(body));
    return PASS;
  };
}
