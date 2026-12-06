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
const watchers = new Set<() => void>();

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
  for (const notify of watchers) notify();
}

function watch(listener: () => void): () => void {
  watchers.add(listener);
  return () => watchers.delete(listener);
}

export function useAccountPool(): PoolSettings {
  return useSyncExternalStore(watch, () => current, () => OFF);
}

export function poolOn(settings: PoolSettings, driverKind: string): boolean {
  return settings.providers?.[driverKind] ?? settings.enabled;
}
