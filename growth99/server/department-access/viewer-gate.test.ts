import { describe, expect, it } from "vitest";

import { viewOnlyRefusal } from "./viewer-gate.ts";

describe("view-only gate", () => {
  it("lets a viewer read and mark things seen", () => {
    expect(viewOnlyRefusal("GET", "/api/bots")).toBe(false);
    expect(viewOnlyRefusal("POST", "/api/bots/b1/read")).toBe(false);
    expect(viewOnlyRefusal("POST", "/api/auth/logout")).toBe(false);
    expect(viewOnlyRefusal("POST", "/api/inbox/n1/read")).toBe(false);
  });

  it("refuses every other write", () => {
    expect(viewOnlyRefusal("POST", "/api/bots/b1/messages")).toBe(true);
    expect(viewOnlyRefusal("PATCH", "/api/bots/b1")).toBe(true);
    expect(viewOnlyRefusal("POST", "/api/routines/r1/run")).toBe(true);
    expect(viewOnlyRefusal("POST", "/api/inbox/n1/done")).toBe(true);
    expect(viewOnlyRefusal("DELETE", "/api/attachments/a1")).toBe(true);
  });
});
