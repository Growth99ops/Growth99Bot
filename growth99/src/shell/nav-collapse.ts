// Growth99 customization: the workspace nav folds to an icon rail and back. The choice is kept per browser, and the
// page reads it through `--g99-nav-width` (screens/shell.css), so everything placed beside the nav follows.
import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react";

import { useMediaQuery } from "@/lib/use-media-query";

export const NAV_COLLAPSED_KEY = "growth99.nav.collapsed";

type Reader = Pick<Storage, "getItem">;
type Writer = Pick<Storage, "setItem" | "removeItem">;

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readNavCollapsed(storage: Reader | null = browserStorage()): boolean {
  try {
    return storage?.getItem(NAV_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeNavCollapsed(collapsed: boolean, storage: Writer | null = browserStorage()): void {
  try {
    if (collapsed) storage?.setItem(NAV_COLLAPSED_KEY, "1");
    else storage?.removeItem(NAV_COLLAPSED_KEY);
  } catch {
    // A private window or a full quota: the choice still holds until the page reloads.
  }
}

const listeners = new Set<() => void>();
let current: boolean | null = null;

function snapshot(): boolean {
  current ??= readNavCollapsed();
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key !== NAV_COLLAPSED_KEY && event.key !== null) return;
    current = readNavCollapsed();
    listener();
  };
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function setNavCollapsed(collapsed: boolean): void {
  current = collapsed;
  writeNavCollapsed(collapsed);
  for (const listener of listeners) listener();
}

export function navFolded(compact: boolean, desktopChoice: boolean, compactChoice: boolean): boolean {
  return compact ? compactChoice : desktopChoice;
}

/** The nav's state, and `<html data-g99-nav="collapsed">` while it is folded, for the stylesheet. */
export function useNavCollapsed(): [boolean, (collapsed: boolean) => void] {
  const compact = useMediaQuery("(min-width: 768px) and (max-width: 1119px)");
  const desktopChoice = useSyncExternalStore(subscribe, snapshot, () => false);
  const [compactChoice, setCompactChoice] = useState(true);
  const collapsed = navFolded(compact, desktopChoice, compactChoice);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (collapsed) root.dataset.g99Nav = "collapsed";
    else delete root.dataset.g99Nav;
    return () => {
      delete root.dataset.g99Nav;
    };
  }, [collapsed]);
  return [collapsed, useCallback((next: boolean) => compact ? setCompactChoice(next) : setNavCollapsed(next), [compact])];
}
