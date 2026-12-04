import { describe, expect, it } from "vitest";

import { withoutAccountNames } from "./member-view.ts";

describe("Connected tools for members", () => {
  it("keeps whether an app is connected and drops whose account it is", () => {
    const body = { configured: true, services: { gmail: { connected: true, status: "ACTIVE", accounts: [{ id: "ca_123", alias: "lalit@growth99.com", status: "ACTIVE" }] }, slack: { connected: false } } };
    expect(withoutAccountNames(body)).toEqual({ configured: true, services: { gmail: { connected: true, status: "ACTIVE", accounts: [{ id: "account-1", status: "ACTIVE" }] }, slack: { connected: false } } });
  });

  it("leaves other answers alone", () => {
    expect(withoutAccountNames({ configured: false, services: {} })).toEqual({ configured: false, services: {} });
    expect(withoutAccountNames(null)).toBeNull();
  });
});
