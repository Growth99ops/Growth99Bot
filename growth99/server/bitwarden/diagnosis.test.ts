import { describe, expect, it } from "vitest";

import { countItems, diagnose } from "./diagnosis.ts";

const login = (id: string, password: string | null, organizationId?: string) => ({
  id, type: 1, name: "secret-name", ...(organizationId ? { organizationId } : {}),
  login: { username: "u", password, uris: [{ uri: "https://a.example" }] },
});

describe("Bitwarden diagnosis", () => {
  it("names an organization whose membership was never confirmed", () => {
    const result = diagnose(countItems([]), [{ id: "o1", name: "Growth99", status: 1, enabled: true }], "bot@example.com");
    expect(result.total).toBe(0);
    expect(result.organizations).toEqual([{ name: "Growth99", status: "accepted", enabled: true, items: 0 }]);
    expect(result.hints.join(" ")).toContain("confirm bot@example.com");
  });

  it("counts shared and personal items and logins whose passwords are hidden", () => {
    const result = diagnose(
      countItems([login("a", "pw", "o1"), login("b", null, "o1"), login("c", "pw"), { id: "d", type: 3 }]),
      [{ id: "o1", name: "Growth99", status: 2, enabled: true }],
      undefined,
    );
    expect(result).toMatchObject({ total: 4, shared: 2, personal: 2, loginsWithoutPassword: 1, byType: { login: 3, card: 1 } });
    expect(result.organizations[0]).toMatchObject({ status: "confirmed", items: 2 });
    expect(result.hints.some((hint) => hint.includes("hides passwords"))).toBe(true);
  });

  it("explains an account that has nothing and belongs to nothing", () => {
    expect(diagnose(countItems([]), [], "bot@example.com").hints[0]).toContain("belongs to no organization");
  });

  it("tells a confirmed member with no collection access what to change", () => {
    const result = diagnose(countItems([]), [{ id: "o1", name: "Growth99", status: 2, enabled: true }], "bot@example.com");
    expect(result.hints[0]).toContain("Collections");
  });

  it("keeps no names or values from Bitwarden", () => {
    const result = diagnose(countItems([login("a", "hunter2", "o1")]), [{ id: "o1", name: "Org", status: 2 }], undefined);
    expect(JSON.stringify(result)).not.toMatch(/hunter2|secret-name|a\.example/);
  });
});
