import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const openPeople = (): void => set(true);
export const closePeople = (): void => set(false);
export const peopleOpen = (): boolean => open;

export function subscribePeople(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePeopleOpen(): boolean {
  return useSyncExternalStore(subscribePeople, peopleOpen, () => false);
}
