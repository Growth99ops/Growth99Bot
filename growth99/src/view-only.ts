// Growth99 customization: a view-only person's app hides the message box. The server refuses their writes either way
// (growth99/server/department-access/viewer-gate.ts); this only spares them a box that cannot send.
import { serverFetch } from "@/lib/relay-server";
import { parseDepartmentAdmin, setDepartmentAdmin, setOwnsProfile, setSignedInAdmin, setSuperAdmin } from "./me";
import { setAccountPool } from "./pool/pool-settings";
import { parseHiddenGroupChats, setHiddenGroupChats } from "./sidebar/hidden-group-chats";

export const ME_PATH = "/api/growth99/me";

export function applyViewOnly(viewOnly: boolean): void {
  if (typeof document === "undefined") return;
  if (viewOnly) document.documentElement.dataset.g99ViewOnly = "";
  else delete document.documentElement.dataset.g99ViewOnly;
}

const REFRESH_TIMEOUT_MS = 10_000;
const REFRESH_EVERY_MS = 120_000;
let inFlight: Promise<boolean> | null = null;

/** Reads `/api/growth99/me` and applies it: view-only, hidden group chats, the account pool, admin and profile owner.
 * Returns whether an answer arrived; without one everything stays as it was, never back to the defaults. */
export function refreshAppInfo(timeoutMs = REFRESH_TIMEOUT_MS): Promise<boolean> {
  inFlight ??= readAppInfo(timeoutMs).finally(() => { inFlight = null; });
  return inFlight;
}

async function readAppInfo(timeoutMs: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await serverFetch(ME_PATH, { signal: controller.signal });
    if (!res.ok) return false;
    const body: unknown = await res.json();
    if (!body || typeof body !== "object") return false;
    applyViewOnly(Reflect.get(body, "viewOnly") === true);
    setHiddenGroupChats(parseHiddenGroupChats(Reflect.get(body, "hiddenGroupChats")));
    setAccountPool(Reflect.get(body, "accountPool"));
    setSignedInAdmin(Reflect.get(body, "admin") === true);
    setOwnsProfile(Reflect.get(body, "ownsProfile") !== false);
    setDepartmentAdmin(parseDepartmentAdmin(Reflect.get(body, "departmentAdmin")));
    setSuperAdmin(Reflect.get(body, "superAdmin") === true);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function bootstrapViewOnly(): Promise<void> {
  if (!(await refreshAppInfo())) await refreshAppInfo();
}

/** Keeps what `/me` says current while the app is open: on mount (also after signing in), when the window comes back,
 * and every two minutes, so another admin's change and a slow first answer both catch up. */
export function watchAppInfo(): () => void {
  if (typeof window === "undefined") return () => {};
  void refreshAppInfo();
  const onFocus = () => { if (document.visibilityState !== "hidden") void refreshAppInfo(); };
  const timer = window.setInterval(onFocus, REFRESH_EVERY_MS);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onFocus);
  };
}
