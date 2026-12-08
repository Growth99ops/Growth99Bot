// Growth99 customization: after a member signs in to a shared MCP server in Apps → MCP servers, the list is read again
// and nothing more. Testing its tools and turning it on stay admins' (growth99/README.md, "Signing in to an MCP server").
import { signedInAdmin } from "./me";

/** True when the sign-in was a member's and is finished here; false lets upstream test and turn on the server. */
export async function memberSignedInMcp<T>(read: (path: string) => Promise<{ servers?: T[] }>, show: (servers: T[] | undefined) => unknown): Promise<boolean> {
  if (signedInAdmin()) return false;
  show((await read("/api/mcp/servers")).servers);
  return true;
}
