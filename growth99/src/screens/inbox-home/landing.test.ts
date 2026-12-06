import { describe, expect, it } from "vitest";

import type { AppState } from "@/state/store";
import { placeKey } from "./home-state";
import { landsOnHome } from "./landing";

describe("opening the app", () => {
  it("lands on Home on desktop, fresh or returning", () => {
    expect(landsOnHome({ search: "", hash: "" }, true)).toBe(true);
    expect(landsOnHome({ search: "?", hash: "#" }, true)).toBe(true);
  });

  it("keeps deep links and phones as they were", () => {
    expect(landsOnHome({ search: "?thread=t1&bot=b1", hash: "" }, true)).toBe(false);
    expect(landsOnHome({ search: "?desktop-settings=phone", hash: "" }, true)).toBe(false);
    expect(landsOnHome({ search: "?connect=abc", hash: "" }, true)).toBe(false);
    expect(landsOnHome({ search: "", hash: "#section" }, true)).toBe(false);
    expect(landsOnHome({ search: "", hash: "" }, false)).toBe(false);
  });
});

describe("where the window is", () => {
  const state = (over: Partial<AppState>) => ({
    hydrated: true, config: {}, activeView: "chat", selectedId: "b1", settingsOpen: false,
    bots: [{ id: "b1", threadId: "t1" }], ...over,
  }) as unknown as AppState;

  it("is unknown until the first snapshot and the config are in", () => {
    expect(placeKey(state({ hydrated: undefined }))).toBeNull();
    expect(placeKey(state({ config: null as unknown as AppState["config"] }))).toBeNull();
  });

  it("changes with the page, the bot, its thread and Settings", () => {
    const here = placeKey(state({}));
    expect(here).not.toBeNull();
    expect(placeKey(state({ activeView: "team-map" }))).not.toBe(here);
    expect(placeKey(state({ selectedId: "b2" }))).not.toBe(here);
    expect(placeKey(state({ bots: [{ id: "b1", threadId: "t2" }] as AppState["bots"] }))).not.toBe(here);
    expect(placeKey(state({ settingsOpen: true }))).not.toBe(here);
    expect(placeKey(state({}))).toBe(here);
  });
});
