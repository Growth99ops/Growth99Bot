import { describe, expect, it } from "vitest";

import { connectBlocked, setupNote, toolRows, toolState } from "./connected-tools";

describe("connected tools", () => {
  it("gives each tool one state from its accounts", () => {
    expect(toolState({ connected: true })).toBe("connected");
    expect(toolState({ connected: true, accounts: [{ id: "a", status: "EXPIRED" }] })).toBe("reconnect");
    expect(toolState({ connected: false, accounts: [{ id: "a", status: "INITIATED" }] })).toBe("connecting");
    expect(toolState({ connected: false, accounts: [{ id: "a", status: "EXPIRED" }, { id: "b", status: "ACTIVE" }] })).toBe("connected");
    expect(toolState({ connected: false })).toBe("off");
  });

  it("lists tools needing a sign-in first and leaves never-connected tools to the catalog", () => {
    const rows = toolRows({
      gmail: { connected: true },
      github: { connected: false, accounts: [{ id: "x", status: "EXPIRED" }] },
      slack: { connected: false },
    }, new Map([["gmail", "Gmail"]]));
    expect(rows.map((row) => [row.name, row.state])).toEqual([["Github", "reconnect"], ["Gmail", "connected"]]);
  });

  it("always says why Connect cannot be used", () => {
    expect(connectBlocked(false)).toMatch(/Only an admin/);
    expect(connectBlocked(true)).toBeNull();
    expect(connectBlocked(null)).toBeNull();
    expect(setupNote("unavailable", undefined)).toMatch(/not reachable/);
    expect(setupNote("managed", "ready")).toBeNull();
  });
});
