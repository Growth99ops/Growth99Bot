import { describe, expect, it } from "vitest";

import { parseRoute, placeOf, refines, routeOf, routePath, type Route, type ShellSnapshot } from "./routes";

const shot = (over: Partial<ShellSnapshot>): ShellSnapshot => ({
  home: false, people: false, advanced: true, simple: null, activeView: "chat", selectedId: null, appSettingsOpen: false, appSettingsSection: "overview", ...over,
});

describe("addresses", () => {
  it("round-trips every place", () => {
    const routes: Route[] = [
      { place: "home" }, { place: "bots" }, { place: "bots", botId: "65caccc0-65e7-4838" }, { place: "bot-map" }, { place: "automations" },
      { place: "people" }, { place: "settings" }, { place: "settings", section: "ai" }, { place: "settings", section: "tools" }, { place: "settings", section: "usage" }, { place: "my-apps" },
    ];
    for (const route of routes) expect(parseRoute(routePath(route))).toEqual(route);
  });

  it("reads / and a trailing slash as their place", () => {
    expect(parseRoute("/")).toEqual({ place: "home" });
    expect(parseRoute("/automations/")).toEqual({ place: "automations" });
    expect(routePath({ place: "home" }, true)).toBe("/");
  });

  it("leaves other addresses to upstream and refuses odd bot ids", () => {
    expect(parseRoute("/pair")).toBeNull();
    expect(parseRoute("/desktop-viewer")).toBeNull();
    expect(parseRoute("/bots/a/b")).toBeNull();
    expect(parseRoute("/bots/%3Cscript%3E")).toBeNull();
    expect(parseRoute("/bots/%E0%A4%A")).toBeNull();
  });

  it("opens Settings' first page for a section it does not know", () => {
    expect(parseRoute("/settings/nope")).toEqual({ place: "settings" });
    expect(routePath({ place: "settings", section: "overview" })).toBe("/settings");
  });

  it("puts Bot map under Bots and Usage and My apps under Settings", () => {
    expect(placeOf({ place: "bot-map" })).toBe("bots");
    expect(placeOf({ place: "my-apps" })).toBe("settings");
  });
});

describe("what is on screen", () => {
  it("reads upstream's views", () => {
    expect(routeOf(shot({ activeView: "routines" }))).toEqual({ place: "automations" });
    expect(routeOf(shot({ activeView: "team-map" }))).toEqual({ place: "bot-map" });
    expect(routeOf(shot({ activeView: "published-apps" }))).toEqual({ place: "my-apps" });
    expect(routeOf(shot({ selectedId: "abc" }))).toEqual({ place: "bots", botId: "abc" });
    expect(routeOf(shot({ activeView: "files" }))).toBeNull();
  });

  it("puts the Growth99 pages and Settings over the view below", () => {
    expect(routeOf(shot({ home: true, selectedId: "abc" }))).toEqual({ place: "home" });
    expect(routeOf(shot({ people: true, selectedId: "abc" }))).toEqual({ place: "people" });
    expect(routeOf(shot({ home: true, appSettingsOpen: true, appSettingsSection: "ai" }))).toEqual({ place: "settings", section: "ai" });
    expect(routeOf(shot({ appSettingsOpen: true, appSettingsSection: "workspaces" }))).toEqual({ place: "settings" });
  });

  it("names Simple mode's four Settings sections", () => {
    const simple = (over: Partial<ShellSnapshot>) => routeOf(shot({ advanced: false, appSettingsOpen: true, ...over }));
    expect(simple({ appSettingsSection: "overview" })).toEqual({ place: "settings" });
    expect(simple({ appSettingsSection: "vault" })).toEqual({ place: "settings", section: "logins" });
    expect(simple({ appSettingsSection: "usage" })).toEqual({ place: "settings", section: "usage" });
    expect(simple({ appSettingsSection: "overview", simple: "tools" })).toEqual({ place: "settings", section: "tools" });
    expect(simple({ appSettingsSection: "ai" })).toEqual({ place: "settings", section: "ai" });
    expect(parseRoute("/settings/logins")).toEqual({ place: "settings", section: "logins" });
  });

  it("replaces, not adds, when /bots only gains its bot", () => {
    expect(refines({ place: "bots" }, { place: "bots", botId: "abc" })).toBe(true);
    expect(refines({ place: "bots", botId: "abc" }, { place: "bots", botId: "def" })).toBe(false);
    expect(refines({ place: "home" }, { place: "bots", botId: "abc" })).toBe(false);
  });
});
