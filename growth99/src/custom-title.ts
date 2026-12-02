// Growth99 customization: the browser tab's title, set by an admin in Settings → Appearance.
import { productName } from "@/lib/brand";
import { titleWithUnread } from "@/lib/bot-unread";
import { serverFetch } from "@/lib/relay-server";

export const BRANDING_PATH = "/api/growth99/branding";
const SHOWN_COUNT = /^\((\d+)\) /;

let custom: string | null = null;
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

/** Runs after upstream's brand has named the window, so the custom title is the last word. Never throws or blocks
 * the page for long: without an answer the window keeps upstream's name. */
export async function bootstrapCustomTitle(timeoutMs = 1500): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await serverFetch(BRANDING_PATH, { signal: controller.signal });
    if (!res.ok) return;
    const body: unknown = await res.json();
    const title = body && typeof body === "object" ? Reflect.get(body, "title") : null;
    if (typeof title === "string" && title.trim()) applyCustomTitle(title);
  } catch {
    // keep upstream's name
  } finally {
    clearTimeout(timer);
  }
}
