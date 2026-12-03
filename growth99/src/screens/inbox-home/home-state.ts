import { useEffect, useRef, useSyncExternalStore } from "react";

import { useStoreSelector } from "@/state/store-select";

let open = false;
let focus: string | null = null;
const listeners = new Set<() => void>();

function set(nextOpen: boolean, nextFocus: string | null) {
  if (open === nextOpen && focus === nextFocus) return;
  open = nextOpen;
  focus = nextFocus;
  for (const listener of listeners) listener();
}

/** Opens Home; `reading` is an inbox line to bring into view there, as upstream's inbox would have opened it. */
export const openHome = (at: { reading?: string | null } = {}) => set(true, at.reading ?? null);
export const closeHome = () => set(false, null);
export const clearHomeFocus = () => set(open, null);

export function useHomeFocus(): string | null {
  return useSyncExternalStore(subscribe, () => focus, () => null);
}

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
