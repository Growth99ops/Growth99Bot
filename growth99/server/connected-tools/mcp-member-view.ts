// Members open Apps → MCP servers and see which servers the bots can use. Upstream answers that list only to admins, so
// the panel waited on its spinner. Adding, changing and removing a server stay admins'.
import type { RouteHandler } from "../../../server/routes/pass.ts";
import { PASS } from "../../../server/routes/pass.ts";

const SHOWN = ["name", "type", "enabled", "apps", "scope", "managedBy", "keyOff"] as const;

function origin(url: unknown): string {
  try {
    return typeof url === "string" ? new URL(url).origin : "";
  } catch {
    return "";
  }
}

/** A server as a member sees it. Security: no command, arguments, path, query, header or variable name, since those
 * can carry a key. A remote server keeps only its site. A bot's own server is left out: its bot may be one the member
 * cannot see. */
export function memberMcpServer(server: unknown): unknown {
  if (!server || typeof server !== "object") return server;
  const shown: Record<string, unknown> = {};
  for (const key of SHOWN) if (Object.hasOwn(server, key)) shown[key] = Reflect.get(server, key);
  if (Object.hasOwn(server, "url")) return { ...shown, url: origin(Reflect.get(server, "url")), headerKeys: [] };
  return { ...shown, command: "", args: [], envKeys: [] };
}

export function withMemberMcpServers(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const servers = Reflect.get(body, "servers");
  if (!Array.isArray(servers)) return body;
  const shared = servers.filter((server) => !(server && typeof server === "object" && Reflect.get(server, "bot")));
  return { ...body, servers: shared.map(memberMcpServer) };
}

export function createMcpServersMemberView(): RouteHandler {
  return async (ctx) => {
    if (ctx.method !== "GET" || ctx.path !== "/api/mcp/servers") return PASS;
    if (ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    const json = ctx.json;
    ctx.json = (res, status, body) => json(res, status, withMemberMcpServers(body));
    return PASS;
  };
}
