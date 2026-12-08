import { afterEach, describe, expect, it } from "vitest";

import { ownPick, setAccountPool, setOwnPick } from "./pool-settings";

describe("a member lists every account of a pooled provider for their own chat", () => {
  afterEach(() => {
    setOwnPick("iris", false);
    setAccountPool({ enabled: false, otherProviders: false });
  });

  it("is kept per bot", () => {
    const settings = { enabled: false, otherProviders: false };
    setOwnPick("iris", true);
    expect(ownPick(settings, "iris")).toBe(true);
    expect(ownPick(settings, "atlas")).toBe(false);
    setOwnPick("iris", false);
    expect(ownPick(settings, "iris")).toBe(false);
  });

  it("gives way to an admin's pin, which the server keeps", () => {
    setOwnPick("iris", true);
    expect(ownPick({ enabled: false, otherProviders: false, pinned: { iris: true } }, "iris")).toBe(false);
  });
});
