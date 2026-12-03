import { describe, expect, it, vi } from "vitest";
import { PASS } from "../../server/routes/pass.ts";
import { createMemberAccountsGate } from "./member-accounts.ts";

const ctx = (path: string, scopes: string[], method = "POST") => ({
  path, method, auth: { kind: "session", scopes, session: {} }, req: { resume: vi.fn() }, res: {},
  json: vi.fn((_res: unknown, status: number, body: unknown) => ({ status, body })),
});

describe("member accounts gate", () => {
  const gate = createMemberAccountsGate((id) => id === "antigravity");

  it("refuses a member signing in over an account that is signed in", async () => {
    const call = ctx("/api/instances/antigravity/auth/start", ["client"]);
    await gate(call as never);
    expect(call.json).toHaveBeenCalledWith({}, 403, expect.objectContaining({ error: expect.stringContaining("already signed in") }));
  });

  it("lets a member sign in a new account, and an admin sign in any", async () => {
    expect(await gate(ctx("/api/instances/antigravity-2/auth/start", ["client"]) as never)).toBe(PASS);
    expect(await gate(ctx("/api/instances/antigravity/auth/start", ["admin", "client"]) as never)).toBe(PASS);
  });
});
