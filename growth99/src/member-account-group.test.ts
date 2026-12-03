import { describe, expect, it } from "vitest";

import { memberAccountGroupOf } from "./member-account-group";

describe("memberAccountGroupOf", () => {
  it("groups members' read-only accounts by provider", () => {
    expect(memberAccountGroupOf({ driverKind: "claudeAgent" })).toBe("claude");
    expect(memberAccountGroupOf({ driverKind: "antigravityAgent" })).toBe("antigravity");
    expect(memberAccountGroupOf({ driverKind: "codex" })).toBe("chatgpt");
  });

  it("leaves out pay-per-use keys, custom endpoints and other engines", () => {
    expect(memberAccountGroupOf({ driverKind: "codex", access: "api" })).toBeNull();
    expect(memberAccountGroupOf({ driverKind: "claudeAgent", access: "custom" })).toBeNull();
    expect(memberAccountGroupOf({ driverKind: "grokAgent" })).toBeNull();
    expect(memberAccountGroupOf({ driverKind: "claudeAgent", trialCredit: "active" })).toBeNull();
  });
});
