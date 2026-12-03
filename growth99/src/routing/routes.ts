// Growth99 customization: the app's addresses (owner QA §6.1). Five places, each with a real URL, so Back and Forward
// work, a refresh keeps the place and a link can be shared. The store stays the source of truth: these functions only
// translate between an address and upstream's own state.
import { isSettingsPage } from "@/components/settings/settings-pages";
import type { SettingsPageId } from "@/state/store";

export type Place = "home" | "bots" | "automations" | "people" | "settings";

export type Route =
  | { place: "home" }
  | { place: "bots"; botId?: string }
  | { place: "bot-map" }
  | { place: "automations" }
  | { place: "people" }
  | { place: "settings"; section?: SettingsPageId }
  | { place: "usage" }
  | { place: "my-apps" };

export const PLACES: ReadonlyArray<{ place: Place; label: string }> = [
  { place: "home", label: "Home" },
  { place: "bots", label: "Bots" },
  { place: "automations", label: "Automations" },
  { place: "people", label: "People" },
  { place: "settings", label: "Settings" },
];

const BOT_ID = /^[\w-]{1,128}$/;

export function placeOf(route: Route): Place {
  switch (route.place) {
    case "bot-map": return "bots";
    case "usage": case "my-apps": return "settings";
    default: return route.place;
  }
}

/** The address of a route. `homeAtRoot`: the desktop app keeps `/home` for its own start page, so Home is `/` there. */
export function routePath(route: Route, homeAtRoot = false): string {
  switch (route.place) {
    case "home": return homeAtRoot ? "/" : "/home";
    case "bots": return route.botId ? `/bots/${encodeURIComponent(route.botId)}` : "/bots";
    case "bot-map": return "/bots/map";
    case "automations": return "/automations";
    case "people": return "/people";
    case "usage": return "/settings/usage";
    case "my-apps": return "/settings/my-apps";
    case "settings": return route.section && route.section !== "overview" ? `/settings/${route.section}` : "/settings";
  }
}

/** The route an address names; null for an address that is not one of ours (it is then left to upstream). */
export function parseRoute(pathname: string): Route | null {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  if (parts.length === 0) return { place: "home" };
  const [first, second, ...rest] = parts;
  if (rest.length) return null;
  switch (first) {
    case "home": return second ? null : { place: "home" };
    case "automations": return second ? null : { place: "automations" };
    case "people": return second ? null : { place: "people" };
    case "bots": {
      if (!second) return { place: "bots" };
      if (second === "map") return { place: "bot-map" };
      let id: string;
      try {
        id = decodeURIComponent(second);
      } catch {
        return null;
      }
      return BOT_ID.test(id) ? { place: "bots", botId: id } : null;
    }
    case "settings": {
      if (!second) return { place: "settings" };
      if (second === "usage") return { place: "usage" };
      if (second === "my-apps") return { place: "my-apps" };
      return isSettingsPage(second) ? { place: "settings", section: second } : { place: "settings" };
    }
    default: return null;
  }
}

/** What the window shows, read from upstream's store and the Growth99 pages that sit over it. */
export interface ShellSnapshot {
  home: boolean;
  people: boolean;
  usage: boolean;
  activeView: string;
  selectedId: string | null;
  appSettingsOpen: boolean;
  appSettingsSection: string;
}

/** The route of what is on screen; null for a page that has no address of its own (it keeps the last one). */
export function routeOf(shot: ShellSnapshot): Route | null {
  if (shot.usage) return { place: "usage" };
  if (shot.appSettingsOpen) {
    if (shot.appSettingsSection === "usage") return { place: "usage" };
    if (shot.people && shot.appSettingsSection === "people") return { place: "people" };
    return { place: "settings", section: isSettingsPage(shot.appSettingsSection) ? shot.appSettingsSection : undefined };
  }
  if (shot.people) return { place: "people" };
  if (shot.home) return { place: "home" };
  switch (shot.activeView) {
    case "routines": return { place: "automations" };
    case "team-map": return { place: "bot-map" };
    case "published-apps": return { place: "my-apps" };
    case "chat": return shot.selectedId && BOT_ID.test(shot.selectedId) ? { place: "bots", botId: shot.selectedId } : { place: "bots" };
    default: return null;
  }
}

export function sameRoute(a: Route | null, b: Route | null): boolean {
  if (!a || !b) return a === b;
  return routePath(a) === routePath(b);
}

/** A move that only fills in what an address left open (the bot `/bots` showed), so it replaces the entry, not adds. */
export function refines(from: Route | null, to: Route): boolean {
  if (!from) return true;
  return from.place === "bots" && !from.botId && to.place === "bots";
}
