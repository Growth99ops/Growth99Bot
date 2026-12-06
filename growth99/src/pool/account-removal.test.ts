import { describe, expect, it } from "vitest";
import { accountRoute, botsBlockingRemoval, hideWords, hidesAccount } from "./account-removal";

const account = (instanceId: string, driverKind: string, authenticated: boolean) => ({ instanceId, driverKind, snapshot: { state: "available", authenticated } });

describe("getting rid of an AI account", () => {
  const builtIn = account("antigravity", "antigravityAgent", false);
  const added = account("antigravity-2", "antigravityAgent", true);

  it("offers Hide for a built-in Antigravity or Claude account that is not signed in", () => {
    expect(hidesAccount("antigravity", builtIn, false, false)).toBe(true);
    expect(hidesAccount("claude", account("claude", "claudeAgent", false), false, false)).toBe(true);
    expect(hidesAccount("antigravity", account("antigravity", "antigravityAgent", true), false, false)).toBe(false);
    expect(hidesAccount("antigravity", added, false, true)).toBe(false);
    expect(hidesAccount("chatgpt", account("chatgpt", "codex", false), false, false)).toBe(false);
    expect(hidesAccount("chatgpt", account("chatgpt", "codex", true), true, false)).toBe(true);
  });

  it("lets another signed-in account of the provider take the bots of a built-in account", () => {
    expect(botsBlockingRemoval(2, builtIn, [builtIn, added])).toBe(0);
    expect(botsBlockingRemoval(2, builtIn, [builtIn, account("antigravity-3", "antigravityAgent", false)])).toBe(2);
    expect(botsBlockingRemoval(1, account("chatgpt", "codex", false), [account("chatgpt", "codex", false), account("codex", "codex", true)])).toBe(1);
  });

  it("asks the server to move the bots before a Claude or Antigravity account is hidden", () => {
    expect(accountRoute("/api/instances/antigravity", "hide", "antigravity")).toBe("/api/instances/antigravity?moveBots=1");
    expect(accountRoute("/api/instances/chatgpt", "hide", "chatgpt")).toBe("/api/instances/chatgpt");
    expect(accountRoute("/api/instances/antigravity-2", "remove", "antigravity")).toBe("/api/instances/antigravity-2");
  });

  it("names the action plainly, keeping upstream's words on ChatGPT's rows", () => {
    expect(hideWords("antigravity", { label: "Hide", hint: "" }).label).toBe("Hide this account");
    expect(hideWords("chatgpt", { label: "Hide", hint: "h" })).toEqual({ label: "Hide", hint: "h" });
  });
});
