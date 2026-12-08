// Growth99 customization: members sign in to and test shared MCP servers in Apps → MCP servers; turning one on stays
// admins' (growth99/server/connected-tools/mcp-panel-gate.ts).
import { departmentAdminNow, signedInAdmin } from "./me";

/** Whether a server that answered its test may be turned on from here: an admin's or the owner's, never a member's.
 * Until the server has said who is signed in, upstream's flow runs and the server refuses a member's switch. */
export function mayTurnOnMcp(): boolean {
  return departmentAdminNow() === null || signedInAdmin();
}
