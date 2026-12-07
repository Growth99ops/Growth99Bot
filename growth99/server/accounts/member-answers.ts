// Growth99 customization: a member who adds an AI account gets back the same read-only copy of the account list that
// `GET /api/instances` gives them. Upstream's add-account routes answer with the admin's copy: every account's address,
// CLI paths and install details.
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { memberInstances } from "../../../server/routes/instances.ts";

const ADD_ACCOUNT = /^\/api\/instances\/(?:antigravity|claude|chatgpt)-accounts$/;

export function withMemberInstances(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const instances = Reflect.get(body, "instances");
  return Array.isArray(instances) ? { ...body, instances: memberInstances(instances) } : body;
}

export function createMemberAddAccountAnswers(): RouteHandler {
  return async (ctx) => {
    if (ctx.method !== "POST" || !ADD_ACCOUNT.test(ctx.path)) return PASS;
    if (ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    const json = ctx.json;
    ctx.json = (res, status, body) => json(res, status, withMemberInstances(body));
    return PASS;
  };
}
