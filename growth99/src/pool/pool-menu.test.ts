import { describe, expect, it } from "vitest";
import { poolEntry, poolEntryWords, pooledDuplicates } from "./AccountPool";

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

describe("a pooled provider is one entry in the model menu", () => {
  const settings = { enabled: false, otherProviders: false, providers: { antigravityAgent: true } };
  const signedIn = { authenticated: true, state: "available" };
  const signedOut = { authenticated: false, state: "available" };
  const pool = [
    { instanceId: "antigravity", driverKind: "antigravityAgent", snapshot: signedOut },
    { instanceId: "antigravity-2", driverKind: "antigravityAgent", snapshot: signedIn },
    { instanceId: "antigravity-3", driverKind: "antigravityAgent", snapshot: signedIn },
  ];

  it("stands for a signed-in account, never a signed-out one, so the pool never reads Sign in", () => {
    expect(poolEntry(pool, "claude")?.instanceId).toBe("antigravity-2");
    expect(poolEntry(pool, "antigravity")?.instanceId).toBe("antigravity-2");
    expect(poolEntry(pool, "antigravity-3")?.instanceId).toBe("antigravity-3");
    expect(pooledDuplicates(pool, settings, "claude")).toEqual(["antigravity", "antigravity-3"]);
  });

  it("reads Antigravity · Pool of N accounts, and says the same-plan rule", () => {
    const entry = { instance: pool[1]!, provider: "Antigravity" };
    const words = poolEntryWords(entry, [entry], pool, settings);
    expect(words?.heading).toBe("Antigravity · Pool of 3 accounts");
    expect(words?.label).toBe("Antigravity");
    expect(words?.how).toContain("stands in while it is signed out");
  });

  it("lists accounts one by one when the bot is kept on one account or the provider is not pooled", () => {
    const groups = pool.map((instance) => ({ instance, provider: "Antigravity" }));
    expect(poolEntryWords(groups[1]!, groups, pool, settings)).toBeNull();
    expect(poolEntryWords(groups[1]!, [groups[1]!], pool, { enabled: false, otherProviders: false })).toBeNull();
  });
});
