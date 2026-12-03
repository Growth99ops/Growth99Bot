import { useEffect, useRef, useSyncExternalStore } from "react";

import { useStoreSelector } from "@/state/store-select";

let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const openHome = () => set(true);
export const closeHome = () => set(false);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useHomeOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}

/** Calls `leave` once anything else takes over the window: another page, a bot, a room, a conversation or Settings. */
export function useLeaveOnNavigation(leave: () => void) {
  const where = useStoreSelector((state) => {
    const bot = state.bots.find((one) => one.id === state.selectedId);
    return `${state.activeView}|${state.selectedId}|${bot?.threadId ?? ""}|${state.settingsOpen}`;
  });
  const first = useRef(where);
  useEffect(() => { if (where !== first.current) leave(); }, [where, leave]);
}
