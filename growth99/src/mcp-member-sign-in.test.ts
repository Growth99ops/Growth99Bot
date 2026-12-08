import { afterEach, describe, expect, it } from "vitest";

import { setDepartmentAdmin, setSignedInAdmin } from "./me";
import { mayTurnOnMcp } from "./mcp-member-sign-in";

describe("after a test or sign-in in Apps → MCP servers", () => {
  afterEach(() => setSignedInAdmin(false));

  it("keeps upstream's flow until the server says who is signed in", () => {
    expect(mayTurnOnMcp()).toBe(true);
  });

  it("turns the server on only for an admin", () => {
    setDepartmentAdmin([]);
    expect(mayTurnOnMcp()).toBe(false);
    setDepartmentAdmin(["Infra"]);
    expect(mayTurnOnMcp()).toBe(false);
    setSignedInAdmin(true);
    setDepartmentAdmin([]);
    expect(mayTurnOnMcp()).toBe(true);
  });
});
