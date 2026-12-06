import { describe, expect, it } from "vitest";

import type { ModelSelection } from "../../../server/contracts.ts";
import { PASS } from "../../../server/routes/pass.ts";
import { createMoveOffAccountGate, moveOffAccount, replacementAccount } from "./move-off-account.ts";

const accounts = () => [
  { instanceId: "antigravity", driverKind: "antigravityAgent" },
  { instanceId: "antigravity-a", driverKind: "antigravityAgent" },
  { instanceId: "antigravity-b", driverKind: "antigravityAgent" },
  { instanceId: "claude", driverKind: "claudeAgent" },
];

describe("removing an AI account in use", () => {
  it("picks another signed-in account of the same provider", () => {
    expect(replacementAccount("antigravity-a", accounts, (id) => id === "antigravity-b" || id === "claude")).toBe("antigravity-b");
    expect(replacementAccount("antigravity-a", accounts, (id) => id === "claude")).toBeNull();
    expect(replacementAccount("unknown", accounts, () => true)).toBeNull();
  });

  it("moves bots, backups and the new-bot default, keeping each model", () => {
    const pick = (instanceId: string, model: string) => ({ instanceId, model }) as ModelSelection;
    const bots = [
      { id: "one", modelSelection: pick("antigravity-a", "gemini-pro"), fallback: [pick("antigravity-a", "gemini-flash"), pick("antigravity-b", "gemini-flash")] },
      { id: "two", modelSelection: pick("claude", "opus"), fallback: undefined as ModelSelection[] | undefined },
    ];
    let saved: ModelSelection | undefined;
    const store = {
      bots,
      renameInstances(ids: ReadonlyMap<string, string>) {
        for (const bot of bots) {
          const to = ids.get(bot.modelSelection.instanceId);
          if (to) bot.modelSelection = { ...bot.modelSelection, instanceId: to };
        }
        return 1;
      },
      patchBot(id: string, patch: { fallback: ModelSelection[] | undefined }) {
        bots.find((bot) => bot.id === id)!.fallback = patch.fallback;
      },
    };
    moveOffAccount("antigravity-a", "antigravity-b", { store, defaultModel: () => pick("antigravity-a", "gemini-pro"), saveDefaultModel: (s) => { saved = s; } });
    expect(bots[0]!.modelSelection).toEqual(pick("antigravity-b", "gemini-pro"));
    expect(bots[0]!.fallback).toEqual([pick("antigravity-b", "gemini-flash")]);
    expect(bots[1]!.modelSelection).toEqual(pick("claude", "opus"));
    expect(saved).toEqual(pick("antigravity-b", "gemini-pro"));
  });
});

describe("hiding a built-in AI account in use", () => {
  const gate = (moved: string[]) => createMoveOffAccountGate({
    store: { bots: [], renameInstances: (ids) => { moved.push(...[...ids].map(([from, to]) => `${from}>${to}`)); return 1; }, patchBot: () => undefined },
    accounts,
    signedIn: (id) => id === "antigravity-b",
    defaultModel: () => undefined,
    saveDefaultModel: () => undefined,
    log: () => undefined,
  });
  const request = (method: string, url: string, admin = true) => {
    const parsed = new URL(url, "http://localhost");
    return { method, path: parsed.pathname, url: parsed, auth: admin ? { kind: "loopback" } : { kind: "session", scopes: ["member"] } } as never;
  };

  it("moves the bots off the account first when an admin hides it with moveBots", async () => {
    const moved: string[] = [];
    expect(await gate(moved)(request("PATCH", "/api/instances/antigravity?moveBots=1"))).toBe(PASS);
    expect(moved).toEqual(["antigravity>antigravity-b"]);
  });

  it("moves nothing for a plain settings change, a member, or a built-in account removal upstream refuses", async () => {
    const moved: string[] = [];
    await gate(moved)(request("PATCH", "/api/instances/antigravity"));
    await gate(moved)(request("PATCH", "/api/instances/antigravity?moveBots=1", false));
    await gate(moved)(request("DELETE", "/api/instances/antigravity"));
    expect(moved).toEqual([]);
  });
});
