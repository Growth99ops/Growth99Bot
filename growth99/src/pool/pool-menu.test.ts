import { describe, expect, it } from "vitest";
import { pooledDuplicates } from "./AccountPool";

const accounts = [
  { instanceId: "antigravity", driverKind: "antigravityAgent" },
  { instanceId: "antigravity-2", driverKind: "antigravityAgent" },
  { instanceId: "antigravity-3", driverKind: "antigravityAgent" },
  { instanceId: "claude", driverKind: "claudeAgent" },
  { instanceId: "claude-2", driverKind: "claudeAgent" },
];

describe("pooledDuplicates", () => {
  const settings = { enabled: false, otherProviders: false, providers: { antigravityAgent: true } };

  it("keeps the account in use and hides the pooled provider's other accounts", () => {
    expect(pooledDuplicates(accounts, settings, "antigravity-2")).toEqual(["antigravity", "antigravity-3"]);
  });

  it("keeps the provider's first account when the thread is on another provider", () => {
    expect(pooledDuplicates(accounts, settings, "claude")).toEqual(["antigravity-2", "antigravity-3"]);
  });

  it("hides nothing for providers that are not pooled", () => {
    expect(pooledDuplicates(accounts, { enabled: false, otherProviders: false }, "claude")).toEqual([]);
  });
});
