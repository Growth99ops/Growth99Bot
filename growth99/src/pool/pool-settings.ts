// Growth99 customization: the account pool's settings as the app knows them (from `/api/growth99/me`, and after an
// admin's change). Kept apart from the components so the app's first load reads it without pulling them in.
import { useSyncExternalStore } from "react";

export const POOL_PATH = "/api/growth99/account-pool";

export interface PoolSettings {
  enabled: boolean;
  otherProviders: boolean;
  providers?: Record<string, boolean>;
  pinned?: Record<string, true>;
}

const OFF: PoolSettings = { enabled: false, otherProviders: false };
let current: PoolSettings = OFF;
let shown: PoolSettings = OFF;
const watchers = new Set<() => void>();
const OWN_PICKS_KEY = "growth99.pool.ownPicks";
let ownPicks: ReadonlySet<string> = readOwnPicks();

function readOwnPicks(): ReadonlySet<string> {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(OWN_PICKS_KEY) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

/** The bots whose every account this browser lists in the model menu, for a member's own chat ("Pick one account"
 * without an admin's pin). */
export function setOwnPick(botId: string, on: boolean): void {
  if (ownPicks.has(botId) === on) return;
  const next = new Set(ownPicks);
  if (on) next.add(botId);
  else next.delete(botId);
  ownPicks = next;
  try {
    globalThis.localStorage?.setItem(OWN_PICKS_KEY, JSON.stringify([...next]));
  } catch {
    // a browser that keeps nothing still lists the accounts until the page reloads
  }
  publish();
}

export function ownPick(settings: PoolSettings, botId: string): boolean {
  return ownPicks.has(botId) && settings.pinned?.[botId] !== true;
}

function publish(): void {
  const pinned = { ...current.pinned };
  for (const botId of ownPicks) pinned[botId] = true;
  shown = ownPicks.size ? { ...current, pinned } : current;
  for (const notify of watchers) notify();
}

export function setAccountPool(next: unknown): void {
  if (!next || typeof next !== "object") return;
  const providers = Reflect.get(next, "providers");
  const pinned = Reflect.get(next, "pinned");
  const settings: PoolSettings = {
    enabled: Reflect.get(next, "enabled") === true,
    otherProviders: Reflect.get(next, "otherProviders") === true,
    ...(providers && typeof providers === "object" ? { providers: providers as Record<string, boolean> } : {}),
    ...(pinned && typeof pinned === "object" ? { pinned: pinned as Record<string, true> } : {}),
  };
  if (JSON.stringify(settings) === JSON.stringify(current)) return;
  current = settings;
  publish();
}

function watch(listener: () => void): () => void {
  watchers.add(listener);
  return () => watchers.delete(listener);
}

/** The pool's settings as the model menu reads them: a bot this browser lists every account for counts as kept on one. */
export function useAccountPool(): PoolSettings {
  return useSyncExternalStore(watch, () => shown, () => OFF);
}

/** The server's own settings, for the admins' pin. */
export function serverPinned(botId: string): boolean {
  return current.pinned?.[botId] === true;
}

export function poolOn(settings: PoolSettings, driverKind: string): boolean {
  return settings.providers?.[driverKind] ?? settings.enabled;
}
