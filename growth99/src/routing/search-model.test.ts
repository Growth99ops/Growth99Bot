import { describe, expect, it } from "vitest";

import { searchAutomations, searchBots, searchPeople, searchPlaces } from "./search-model";

const bots = [
  { id: "dns", name: "Infra DNS Bot", title: "", description: "", section: "Infra" },
  { id: "waf", name: "WAF-AWS", title: "AWS WAF rules and alerts", description: "", section: "Infra" },
  { id: "cro", name: "CRO CHIEF", title: "Conversion rate lead", description: "", section: "Marketing" },
  { id: "gone", name: "Hidden helper", hidden: true },
];
const automations = [
  { id: "zoho", botId: "dns", name: "Check Zoho Desk for DNS tickets", prompt: "Check Zoho Desk for open tickets with DNS requests." },
  { id: "health", botId: "cro", name: "Weekly funnel review" },
];

describe("Search", () => {
  it("finds the bot that owns the work by its automations (owner QA B-1)", () => {
    for (const query of ["zoho", "ticket", "tickets", "support", "Zoho desk"]) {
      const hits = searchBots(bots, automations, query);
      expect(hits.map((hit) => hit.bot.id), query).toEqual(["dns"]);
      expect(hits[0]!.because).toBe("Automation: Check Zoho Desk for DNS tickets");
    }
  });

  it("finds bots by name first, then by job line and department", () => {
    expect(searchBots(bots, automations, "waf").map((hit) => hit.bot.id)).toEqual(["waf"]);
    expect(searchBots(bots, automations, "conversion")).toEqual([{ bot: bots[2] }]);
    expect(searchBots(bots, automations, "marketing")).toEqual([{ bot: bots[2], because: "Department: Marketing" }]);
    expect(searchBots(bots, automations, "infra").map((hit) => hit.bot.id)).toEqual(["dns", "waf"]);
  });

  it("never shows hidden bots", () => {
    expect(searchBots(bots, automations, "hidden")).toEqual([]);
    expect(searchBots(bots, automations, "").map((hit) => hit.bot.id)).toEqual(["dns", "waf", "cro"]);
  });

  it("finds automations with their bot, people by address, and places", () => {
    expect(searchAutomations(automations, bots, "zoho").map((hit) => [hit.automation.id, hit.botName])).toEqual([["zoho", "Infra DNS Bot"]]);
    expect(searchPeople([{ email: "ana@example.test", admin: false }, { email: "lalit@example.test", admin: true }], "lal")).toEqual([{ email: "lalit@example.test", admin: true }]);
    expect(searchPlaces([{ id: "usage", label: "Usage", words: "spend cost" }], "cost").map((place) => place.id)).toEqual(["usage"]);
    expect(searchPlaces([{ id: "usage", label: "Usage", words: "spend cost" }], "")).toEqual([]);
  });
});
