import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { SIDEBAR_INLINE } from "@/lib/use-media-query";
import type { AppState } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { landsOnHome, START_SETTLE_MS } from "./landing";

let open = typeof window !== "undefined" && typeof window.matchMedia === "function"
  && landsOnHome(window.location, window.matchMedia(SIDEBAR_INLINE).matches);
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

/** Where the window is, once the first snapshot and the config are in. */
export function placeKey(state: Pick<AppState, "hydrated" | "config" | "bots" | "selectedId" | "activeView" | "settingsOpen">): string | null {
  if (state.hydrated !== true || !state.config) return null;
  const bot = state.bots.find((one) => one.id === state.selectedId);
  return `${state.activeView}|${state.selectedId}|${bot?.threadId ?? ""}|${state.settingsOpen}`;
}

/** Calls `leave` once anything else takes over the window: another page, a bot, a room, a conversation or Settings.
 * Opened while the app starts, it first lets the app restore the last bot and its thread. */
export function useLeaveOnNavigation(leave: () => void) {
  const where = useStoreSelector(placeKey);
  const first = useRef(where);
  const [settled, setSettled] = useState(where !== null);
  useEffect(() => {
    if (settled) return;
    first.current = where;
    if (where === null) return;
    const timer = setTimeout(() => setSettled(true), START_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settled, where]);
  useEffect(() => {
    if (settled && where !== null && where !== first.current) leave();
  }, [settled, where, leave]);
}
