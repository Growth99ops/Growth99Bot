import { useEffect, useRef } from "react";

import { PHONE_LAYOUT } from "@/lib/use-media-query";
import { useStoreRef } from "@/state/store-ref";
import { useStoreSelector } from "@/state/store-select";
import { useHomeOpen } from "../screens/inbox-home/home-state";
import { openGrowth99Usage, useGrowth99UsageOpen } from "../screens/team-apps-usage/usage-page-state";
import { applyRoute, onNavigate } from "./navigate";
import { usePeopleOpen } from "./people-state";
import { parseRoute, refines, routeOf, routePath, sameRoute, type Route } from "./routes";

/** Upstream's phone Back (src/hooks/use-phone-back.ts) marks the history entries it adds with this key. */
const PHONE_BACK_KEY = "ombPhoneBack";

/** One move can take a few renders (a page closes, then the next opens); the address is written once they settle. */
const SETTLE_MS = 40;

const isPhoneEntry = (state: unknown): boolean => typeof state === "object" && state !== null && PHONE_BACK_KEY in state;
const onPhone = (): boolean => typeof window.matchMedia === "function" && window.matchMedia(PHONE_LAYOUT).matches;

/** The desktop app serves its own start page at /home, so Home lives at / there. */
const homeAtRoot = (): boolean => Boolean(window.ogb?.home);

function firstRoute(): Route | null {
  const route = parseRoute(window.location.pathname);
  // A shared chat link (?thread=…) opens that chat, not Home.
  if (route?.place === "home" && window.location.pathname === "/" && /[?&]thread=/.test(window.location.search)) return null;
  return route;
}

function writeUrl(path: string, replace: boolean): void {
  const url = path + window.location.search + window.location.hash;
  if (replace) window.history.replaceState(window.history.state, "", url);
  else window.history.pushState({ growth99: path }, "", url);
}

export function useShellRoute(): Route | null {
  const home = useHomeOpen();
  const usage = useGrowth99UsageOpen();
  const people = usePeopleOpen();
  const activeView = useStoreSelector((state) => state.activeView);
  const selectedId = useStoreSelector((state) => state.selectedId);
  const appSettingsOpen = useStoreSelector((state) => state.appSettingsOpen);
  const appSettingsSection = useStoreSelector((state) => state.appSettingsSection);
  return routeOf({ home, usage, people, activeView, selectedId, appSettingsOpen, appSettingsSection });
}

/**
 * Keeps the address bar and upstream's store in step. The store decides what is on screen; an address (the first one,
 * Back, Forward, or a link) is turned into upstream's own actions. On phones upstream's Back steps inside the app, so
 * there the address is only kept current (refresh and sharing), never stacked.
 */
export function useUrlSync(): Route | null {
  const store = useStoreRef();
  const current = useShellRoute();
  const hydrated = useStoreSelector((state) => state.hydrated === true);
  const appSettingsOpen = useStoreSelector((state) => state.appSettingsOpen);
  const appSettingsSection = useStoreSelector((state) => state.appSettingsSection);
  const latest = useRef(current);
  latest.current = current;
  const pending = useRef<Route | null | undefined>(undefined);
  if (pending.current === undefined) pending.current = firstRoute();
  const fromUrl = useRef(false);

  useEffect(() => {
    if (!appSettingsOpen || appSettingsSection !== "usage") return;
    store.dispatch({ type: "toggleAppSettings", open: false });
    openGrowth99Usage();
  }, [appSettingsOpen, appSettingsSection, store]);

  useEffect(() => {
    if (!hydrated || !pending.current) return;
    const route = pending.current;
    pending.current = null;
    const state = store.state();
    if (route.place === "home" && window.location.pathname === "/" && state.bots.length === 0) return;
    fromUrl.current = true;
    applyRoute(route, state, store.dispatch);
  }, [hydrated, store]);

  const writing = useRef(0);
  useEffect(() => {
    if (!hydrated || pending.current || writing.current) return;
    writing.current = window.setTimeout(() => {
      writing.current = 0;
      const route = latest.current;
      if (!route) return;
      const path = routePath(route, homeAtRoot());
      const replace = fromUrl.current || onPhone() || refines(parseRoute(window.location.pathname), route);
      fromUrl.current = false;
      if (path !== window.location.pathname) writeUrl(path, replace);
    }, SETTLE_MS);
  });
  useEffect(() => () => window.clearTimeout(writing.current), []);

  useEffect(() => {
    const keepAddress = () => {
      const route = latest.current;
      if (route) writeUrl(routePath(route, homeAtRoot()), true);
    };
    const onPop = (event: PopStateEvent) => {
      if (isPhoneEntry(event.state)) {
        window.setTimeout(keepAddress, 0);
        return;
      }
      const route = parseRoute(window.location.pathname);
      if (!route || sameRoute(route, latest.current)) return;
      fromUrl.current = true;
      applyRoute(route, store.state(), store.dispatch);
    };
    window.addEventListener("popstate", onPop);
    const stopNavigate = onNavigate((route) => applyRoute(route, store.state(), store.dispatch));
    return () => {
      window.removeEventListener("popstate", onPop);
      stopNavigate();
    };
  }, [store]);
  return current;
}
