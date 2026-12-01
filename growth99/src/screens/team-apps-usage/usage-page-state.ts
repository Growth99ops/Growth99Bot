// Growth99 customization: whether the full-page Usage screen (Growth99UsagePage) is open. The rail's Usage button opens
// it; any other place in the rail closes it.
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const openGrowth99Usage = (): void => set(true);
export const closeGrowth99Usage = (): void => set(false);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useGrowth99UsageOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}
