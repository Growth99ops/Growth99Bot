// Growth99 customization: which department group chats the app hides (from `/api/growth99/me`, and after an admin's
// change). Kept apart from the sidebar component so the app's first load reads it without pulling the store in.
import { useSyncExternalStore } from "react";

export interface HiddenGroupChats {
  all: boolean;
  departments: string[];
}

const NONE: HiddenGroupChats = { all: false, departments: [] };
let current: HiddenGroupChats = NONE;
const watchers = new Set<() => void>();

export function setHiddenGroupChats(next: HiddenGroupChats | undefined): void {
  current = next ?? NONE;
  for (const watch of watchers) watch();
}

export function parseHiddenGroupChats(value: unknown): HiddenGroupChats {
  if (!value || typeof value !== "object") return NONE;
  const all = Reflect.get(value, "all") === true;
  const departments = Reflect.get(value, "departments");
  return { all, departments: Array.isArray(departments) ? departments.filter((name): name is string => typeof name === "string") : [] };
}

export function hiddenGroupChats(): HiddenGroupChats {
  return current;
}

export function useHiddenGroupChats(): HiddenGroupChats {
  return useSyncExternalStore((watch) => { watchers.add(watch); return () => watchers.delete(watch); }, () => current, () => NONE);
}
