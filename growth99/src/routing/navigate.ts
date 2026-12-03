import type { Dispatch } from "react";

import type { Action, AppState, SettingsPageId } from "@/state/store";
import { closeInbox, currentInboxPanel } from "@/state/inbox";
import { closeHome, openHome } from "../screens/inbox-home/home-state";
import { closeGrowth99Usage, openGrowth99Usage } from "../screens/team-apps-usage/usage-page-state";
import { closePeople, openPeople } from "./people-state";
import { PEOPLE_PAGE } from "./PeopleHost";
import type { Route } from "./routes";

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

const peopleInSettings = (): boolean => PEOPLE_PAGE === null;

function settingsSection(route: Route): SettingsPageId | null {
  if (route.place === "settings") return route.section ?? "overview";
  if (route.place === "people" && peopleInSettings()) return "people";
  return null;
}

/** Puts the window where `route` says, through upstream's own actions. A bot the store does not know is left alone:
 * the caller asks again once the bots have loaded. */
export function applyRoute(route: Route, state: AppState, dispatch: Dispatch<Action>): void {
  if (route.place !== "home") closeHome();
  if (route.place !== "usage") closeGrowth99Usage();
  if (route.place !== "people") closePeople();
  if (currentInboxPanel().open) closeInbox();
  const section = settingsSection(route);
  if (section === null && state.appSettingsOpen) dispatch({ type: "toggleAppSettings", open: false });
  switch (route.place) {
    case "home": return openHome();
    case "usage": return openGrowth99Usage();
    case "automations": return dispatch({ type: "showRoutines" });
    case "bot-map": return dispatch({ type: "showTeamMap" });
    case "my-apps": return dispatch({ type: "showPublishedApps" });
    case "bots": {
      const known = route.botId && [...state.bots, ...state.groups].some((one) => one.id === route.botId);
      if (known) dispatch({ type: "select", id: route.botId! });
      else dispatch({ type: "showChat" });
      return;
    }
    case "people":
      openPeople();
      if (section) dispatch({ type: "toggleAppSettings", open: true, section: "people" });
      return;
    case "settings":
      return dispatch({ type: "toggleAppSettings", open: true, section: section ?? "overview" });
  }
}
