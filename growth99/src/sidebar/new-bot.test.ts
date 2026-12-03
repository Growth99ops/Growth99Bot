import { afterEach, describe, expect, it, vi } from "vitest";

import { growth99HoldsNewBot, setNewBotHost, suggestBotName, submitNewBot, type NewBotAction } from "./new-bot";

afterEach(() => setNewBotHost(null));

describe("New bot asks first", () => {
  it("hands every New bot to the form while one is on screen, so upstream makes nothing", () => {
    const asked: NewBotAction[] = [];
    setNewBotHost((action) => asked.push(action));
    expect(growth99HoldsNewBot({ type: "newBot", section: "Devops" })).toBe(true);
    expect(asked).toEqual([{ type: "newBot", section: "Devops" }]);
  });

  it("leaves New bot to upstream when no form is mounted", () => {
    expect(growth99HoldsNewBot({ type: "newBot" })).toBe(false);
  });

  it("makes the bot only on submit, with the chosen name, job and department", async () => {
    const calls: Array<[string, unknown]> = [];
    const request = vi.fn(async (path: string, init?: { body?: string }) => {
      calls.push([path, init?.body ? JSON.parse(init.body) : undefined]);
      if (path === "/api/bot-defaults") throw new Error("defaults are not reachable here");
      return {};
    });
    const dispatch = vi.fn();
    const onError = vi.fn();
    const result = await submitNewBot({ name: "Zoho Tickets Bot", purpose: "Answer Zoho tickets", department: "Support" }, { type: "newBot", onError }, [], dispatch, false, request as never);
    expect(result.ok).toBe(false);
    expect(calls.map(([path]) => path)).toEqual(["/api/bot-defaults"]);
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: "botAdded" }));
    expect(onError).toHaveBeenCalledWith(expect.stringContaining("could not be made"));
  });
});

describe("suggestBotName", () => {
  it("names the bot from its job", () => {
    expect(suggestBotName("Answer Zoho support tickets every morning")).toBe("Zoho Support Tickets Bot");
    expect(suggestBotName("Check AWS costs")).toBe("AWS Costs Bot");
    expect(suggestBotName("please keep the DNS records tidy")).toBe("DNS Records Tidy Bot");
    expect(suggestBotName("Release bot")).toBe("Release Bot");
    expect(suggestBotName("   ")).toBe("");
  });
});
