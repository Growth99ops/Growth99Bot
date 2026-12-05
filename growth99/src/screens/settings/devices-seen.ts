// Growth99 customization: how many devices Settings last saw, and how many were online, for the nav's count and the
// Overview's Devices tile. The Devices page publishes what it reads; elsewhere one reader publishes it a moment after
// Settings opens, so opening Settings first asks only for what the open page needs.
import { useSyncExternalStore } from "react";

export interface DevicesSeenCount { total: number; online: number }

let seen: DevicesSeenCount | null = null;
const listeners = new Set<() => void>();

export function setDevicesSeen(next: DevicesSeenCount): void {
  if (seen && seen.total === next.total && seen.online === next.online) return;
  seen = next;
  for (const listener of listeners) listener();
}

export function useDevicesSeen(): DevicesSeenCount | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => seen, () => seen);
}

export function countDevices(devices: ReadonlyArray<{ here?: true; status: string }>): DevicesSeenCount {
  const others = devices.filter((device) => !device.here);
  return { total: others.length, online: others.filter((device) => device.status === "online").length };
}
