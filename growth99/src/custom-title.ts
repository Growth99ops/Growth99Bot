// Growth99 customization: the browser tab's title and icon, set by an admin in Settings → Appearance.
import { iconType, productName } from "@/lib/brand";
import { titleWithUnread } from "@/lib/bot-unread";
import { serverFetch } from "@/lib/relay-server";
import { bootstrapViewOnly } from "./view-only";

export const BRANDING_PATH = "/api/growth99/branding";
const SHOWN_COUNT = /^\((\d+)\) /;

const FAVICON_CACHE = "growth99.favicon";

let custom: string | null = null;
let customIcon: string | null = null;
let defaultIcon: { href: string; type: string } | null = null;
const listeners = new Set<() => void>();

export function customTitle(): string | null {
  return custom;
}

export function subscribeCustomTitle(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The page's title: the custom one, else upstream's name, keeping an unread count already shown in front. */
export function applyCustomTitle(title: string | null): void {
  custom = title?.trim() || null;
  for (const listener of listeners) listener();
  if (typeof document === "undefined") return;
  const count = Number(SHOWN_COUNT.exec(document.title)?.[1] ?? 0);
  document.title = titleWithUnread(custom ?? productName(), count);
}

export function customFavicon(): string | null {
  return customIcon;
}

/** Swaps the tab icon, remembering upstream's so null puts it back. Cached in this browser so the next visit, the
 * sign-in page included, shows it before the server answers. */
export function applyCustomFavicon(favicon: string | null): void {
  customIcon = favicon || null;
  for (const listener of listeners) listener();
  try {
    if (customIcon) localStorage.setItem(FAVICON_CACHE, customIcon);
    else localStorage.removeItem(FAVICON_CACHE);
  } catch {
    // private window: the icon still applies to this page
  }
  if (typeof document === "undefined") return;
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) return;
  defaultIcon ??= { href: link.getAttribute("href") ?? "", type: link.getAttribute("type") ?? "" };
  const next = customIcon ? { href: customIcon, type: iconType(customIcon) } : defaultIcon;
  link.setAttribute("href", next.href);
  if (next.type) link.setAttribute("type", next.type);
  else link.removeAttribute("type");
}

function cachedFavicon(): string | null {
  try {
    return localStorage.getItem(FAVICON_CACHE);
  } catch {
    return null;
  }
}

/** Runs after upstream's brand has named the window, so the custom title is the last word. Never throws or blocks
 * the page for long: without an answer the window keeps upstream's name. */
export async function bootstrapCustomTitle(timeoutMs = 1500): Promise<void> {
  void bootstrapViewOnly(timeoutMs);
  const cached = cachedFavicon();
  if (cached) applyCustomFavicon(cached);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await serverFetch(BRANDING_PATH, { signal: controller.signal });
    if (!res.ok) return;
    const body: unknown = await res.json();
    const title = body && typeof body === "object" ? Reflect.get(body, "title") : null;
    if (typeof title === "string" && title.trim()) applyCustomTitle(title);
    const favicon = body && typeof body === "object" ? Reflect.get(body, "favicon") : null;
    applyCustomFavicon(typeof favicon === "string" && favicon ? favicon : null);
  } catch {
    // keep upstream's name and the cached icon
  } finally {
    clearTimeout(timer);
  }
}
