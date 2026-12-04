// Growth99 customization: whose own Vault entries a session keeps on a self-hosted server. Security invariant: only a
// signed-in member with an email address has one, keyed by that address the way upstream keys a Team Cloud member
// (server/person-key.ts); admins keep upstream's whole-server Vault, and a pairing code has no address to key it by.
import { AsyncLocalStorage } from "node:async_hooks";

import { personKey } from "../../../server/person-key.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";

export const NO_ADDRESS_REASON = "You signed in with a pairing code, so there is no email address to keep your own entries under. Sign in with your email address to save your own secrets.";

export function memberVaultPerson(auth: RequestAuth): string | null {
  if (auth.kind !== "session" || auth.scopes.includes("admin")) return null;
  const email = auth.session.email?.trim().toLowerCase();
  return email ? personKey({ id: "", email }) : null;
}

/** The session answering a secret card, for the length of that one request. */
export const cardAnswer = new AsyncLocalStorage<{ auth: RequestAuth; messageId: string }>();
