// Growth99 customization: what a member may do on a shared MCP server in Apps → MCP servers: sign in (start, follow,
// finish, cancel) and test a server reached by URL. Upstream's routes are admin-only; their CLIENT_ALLOW rows open them
// to client sessions while `membersSignInToMcp`, and this gate keeps everyone else who is not an admin out. Adding,
// changing, removing, turning on and signing out a server stay admins'.
import { loadConfig } from "../../../server/config.ts";
import { isRemoteMcpServer, parseStoredMcpServer } from "../../../server/mcp-registry.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { userError } from "../../../server/user-errors.ts";
import { memberSignsInFromMcpCard } from "./mcp-card-sign-in.ts";

/** Matches upstream's own routes in server/routes/mcp-servers.ts. */
export const MCP_PANEL_SIGN_IN = /^\/api\/mcp\/servers\/[a-z][a-z0-9_-]{0,31}\/sign-in(?:\/[0-9a-f-]{36})?$/;
export const MCP_PANEL_TEST = /^\/api\/mcp\/servers\/([a-z][a-z0-9_-]{0,31})\/test$/;

/** Security invariant: a member tests only a server reached by URL, whose test answers fixed messages and tool lists with
 * secrets removed. Testing a command-line server starts its process, so that stays admins'. */
export function memberMayTest(name: string, servers: Record<string, unknown> | undefined): boolean {
  const raw = servers?.[name];
  const parsed = raw === undefined ? null : parseStoredMcpServer(name, raw);
  return Boolean(parsed?.ok && isRemoteMcpServer(parsed.server) && !parsed.server.runsOn);
}

export const COMMAND_TEST_ADMINS_ONLY = "An admin tests this server, because testing it starts a program on the server.";

export function createMcpPanelGate(servers: () => Record<string, unknown> | undefined = () => loadConfig().mcpServers): RouteHandler {
  return async (ctx) => {
    const test = MCP_PANEL_TEST.exec(ctx.path);
    if ((!test && !MCP_PANEL_SIGN_IN.test(ctx.path)) || ctx.auth.kind !== "session" || ctx.auth.scopes.includes("admin")) return PASS;
    if (memberSignsInFromMcpCard(ctx.auth)) {
      if (!test || memberMayTest(test[1]!, servers())) return PASS;
      ctx.json(ctx.res, 403, { error: COMMAND_TEST_ADMINS_ONLY });
      return;
    }
    ctx.json(ctx.res, 403, userError("serverError.auth.lacksScope", { scope: "admin" }));
  };
}
