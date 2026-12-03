import type { Dispatch } from "react";

import type { Action, AppState, SettingsPageId } from "@/state/store";
import { closeInbox, currentInboxPanel } from "@/state/inbox";
import { closeHome, openHome } from "../screens/inbox-home/home-state";
import { chooseSimpleSection, type SimpleSection } from "../screens/settings/simple-sections";
import { closePeople, openPeople } from "./people-state";
import { isSimpleSection, type Route, type SettingsSection } from "./routes";

const NAVIGATE_EVENT = "growth99:navigate";

/** Any Growth99 part can move the window to a route without holding the store: the shell applies it. */
export function navigate(route: Route): void {
  window.dispatchEvent(new CustomEvent<Route>(NAVIGATE_EVENT, { detail: route }));
}

export function onNavigate(apply: (route: Route) => void): () => void {
  const listener = (event: Event) => apply((event as CustomEvent<Route>).detail);
  window.addEventListener(NAVIGATE_EVENT, listener);
  return () => window.removeEventListener(NAVIGATE_EVENT, listener);
}

/** The upstream page each Simple-mode section reads from; Connected tools has none. */
const UPSTREAM_PAGE: Record<SimpleSection, SettingsPageId> = { account: "account", usage: "usage", logins: "vault", tools: "overview" };

const SETTINGS = '[data-look="settings"]';
const WAIT_FOR_SETTINGS_MS = 3000;

/** Runs `then` on the first frame after Settings is on screen (it loads on demand), or gives up. */
function onceSettingsShown(then: () => void): void {
  const started = Date.now();
  const check = () => {
    if (document.querySelector(SETTINGS)) window.requestAnimationFrame(then);
    else if (Date.now() - started < WAIT_FOR_SETTINGS_MS) window.requestAnimationFrame(check);
  };
  window.requestAnimationFrame(check);
}

/** Opens Settings on `section`. A Simple-mode section is picked once Settings is on screen, because Simple Settings
 * forgets its pick when it mounts and whenever upstream's page changes. */
function openSettings(section: SettingsSection | undefined, dispatch: Dispatch<Action>): void {
  if (!section || !isSimpleSection(section)) {
    chooseSimpleSection(null);
    dispatch({ type: "toggleAppSettings", open: true, section: section ?? "overview" });
    return;
  }
  dispatch({ type: "toggleAppSettings", open: true, section: UPSTREAM_PAGE[section] });
  onceSettingsShown(() => chooseSimpleSection(section));
}

/** Puts the window where `route` says, through upstream's own actions. A bot the store does not know is left alone:
 * the caller asks again once the bots have loaded. */
export function applyRoute(route: Route, state: AppState, dispatch: Dispatch<Action>): void {
  if (route.place !== "home") closeHome();
  if (route.place !== "people") closePeople();
  if (currentInboxPanel().open) closeInbox();
  if (route.place !== "settings" && state.appSettingsOpen) dispatch({ type: "toggleAppSettings", open: false });
  switch (route.place) {
    case "home": return openHome();
    case "automations": return dispatch({ type: "showRoutines" });
    case "bot-map": return dispatch({ type: "showTeamMap" });
    case "my-apps": return dispatch({ type: "showPublishedApps" });
    case "bots": {
      const known = route.botId && [...state.bots, ...state.groups].some((one) => one.id === route.botId);
      if (known) dispatch({ type: "select", id: route.botId! });
      else dispatch({ type: "showChat" });
      return;
    }
    case "people": return openPeople();
    case "settings": return openSettings(route.section, dispatch);
  }
}
