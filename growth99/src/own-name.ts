// Growth99 customization: on a self-hosted server the profile's Name field is the owner's. For everyone else it saves
// their own name (the same as "Your name on this server") and shows it at once, instead of changing the owner's.
import { api } from "@/state/store";
import { signedInOwnsProfile } from "./me";

interface OwnName { displayName: string; shownAs: string }

/** Saves `name` as the signed-in person's own name when the server's profile is not theirs; false leaves it to upstream. */
export function saveOwnName(name: string, email: string, saved: (profile: { name: string; email: string }) => void): boolean {
  if (signedInOwnsProfile()) return false;
  void api<OwnName>("/api/me", { method: "PUT", body: JSON.stringify({ displayName: name }), timeoutMs: 10_000 })
    .then((own) => saved({ name: own.shownAs || name, email }))
    .catch(() => {});
  return true;
}
