// Growth99 customization: what a person's chat lines are signed with (owner QA M-16). Upstream signs a line from a session
// with no address and no chosen name with the device's label ("ui", "Chrome on Mac"). Here the person comes first: the
// name they chose, else the profile's name, else their address's local part, and the device label only as a last resort.
// A device paired without an address is the owner's, as upstream and own-profile.ts treat it. The device label stays in
// Settings → Devices.
import { nameFromEmail } from "../../../shared/bot-owner.ts";
import type { OwnerProfile } from "./own-profile.ts";

export interface SenderSession {
  email?: string;
  label: string;
}

/** `upstreamName` is upstream's choice (a chosen name, the owner's profile name, a name from the address, or the label). */
export function personSenderName(session: SenderSession, upstreamName: string, owner: OwnerProfile | undefined): string {
  const label = session.label.trim();
  if (upstreamName.trim() && upstreamName.trim() !== label) return upstreamName;
  const email = session.email?.trim() || "";
  if (email) return nameFromEmail(email);
  const ownerName = owner?.name?.trim();
  if (ownerName) return ownerName;
  const ownerEmail = owner?.email?.trim();
  if (ownerEmail) return nameFromEmail(ownerEmail);
  return upstreamName.trim() || label;
}
