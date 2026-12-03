import { describe, expect, it } from "vitest";

import type { ModelSelection } from "../../../server/contracts.ts";
import { moveOffAccount, replacementAccount } from "./move-off-account.ts";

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
