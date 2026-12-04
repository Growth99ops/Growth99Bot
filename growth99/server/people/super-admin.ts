// Growth99 customization: the super admin is the person who runs the server: the owner on its own machine, or an
// admin session paired with the owner's token, which carries no email address. Admins invited by email are not.
// Only the super admin sees upstream's own branding (About, What's new, release notes, feedback, updates).
import type { RequestAuth } from "../../../server/request-auth.ts";

export function isSuperAdmin(auth: RequestAuth): boolean {
  if (!auth.scopes.includes("admin")) return false;
  return auth.kind !== "session" || !auth.session.email?.trim();
}
