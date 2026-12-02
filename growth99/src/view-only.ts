// Growth99 customization: a view-only person's app hides the message box. The server refuses their writes either way
// (growth99/server/department-access/viewer-gate.ts); this only spares them a box that cannot send.
import { serverFetch } from "@/lib/relay-server";
import { setOwnsProfile, setSignedInAdmin } from "./me";
import { setAccountPool } from "./pool/pool-settings";
import { parseHiddenGroupChats, setHiddenGroupChats } from "./sidebar/hidden-group-chats";

export const ME_PATH = "/api/growth99/me";

export function applyViewOnly(viewOnly: boolean): void {
  if (typeof document === "undefined") return;
  if (viewOnly) document.documentElement.dataset.g99ViewOnly = "";
  else delete document.documentElement.dataset.g99ViewOnly;
}

export async function bootstrapViewOnly(timeoutMs = 1500): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await serverFetch(ME_PATH, { signal: controller.signal });
    if (!res.ok) return;
    const body: unknown = await res.json();
    applyViewOnly(Boolean(body && typeof body === "object" && Reflect.get(body, "viewOnly") === true));
    setHiddenGroupChats(parseHiddenGroupChats(body && typeof body === "object" ? Reflect.get(body, "hiddenGroupChats") : undefined));
    setAccountPool(body && typeof body === "object" ? Reflect.get(body, "accountPool") : undefined);
    setSignedInAdmin(Boolean(body && typeof body === "object" && Reflect.get(body, "admin") === true));
    setOwnsProfile(!(body && typeof body === "object" && Reflect.get(body, "ownsProfile") === false));
  } catch {
    // an older server or no answer: the box stays, and the server still refuses a viewer's message
  } finally {
    clearTimeout(timer);
  }
}
