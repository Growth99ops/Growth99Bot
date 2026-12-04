import { describe, expect, it } from "vitest";

import type { RequestAuth } from "../../../server/request-auth.ts";
import { isSuperAdmin } from "./super-admin.ts";

const session = (email: string | null, scopes: string[]) => ({ kind: "session", via: "cookie", scopes, session: { email, scopes } }) as unknown as RequestAuth;

describe("super admin", () => {
  it("is the owner's token session or this machine, never an invited admin or a member", () => {
    expect(isSuperAdmin(session(null, ["admin", "client"]))).toBe(true);
    expect(isSuperAdmin({ kind: "loopback", scopes: ["admin", "client"] } as unknown as RequestAuth)).toBe(true);
    expect(isSuperAdmin(session("admin@growth99.com", ["admin", "client"]))).toBe(false);
    expect(isSuperAdmin(session(null, ["client"]))).toBe(false);
    expect(isSuperAdmin({ kind: "loopback", scopes: ["client"], trust: "service" } as unknown as RequestAuth)).toBe(false);
  });
});
