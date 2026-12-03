import { describe, expect, it } from "vitest";

import { botFound, botMatches, hiddenRowsCss, shownBots } from "./bot-search";

const dns = { id: "dns", name: "Infra DNS Bot", title: "DNS records", description: "Keeps zones tidy", section: "Devops" };
const site = { id: "site", name: "Site Review", description: "Website grammar and conversion reviews", unread: true };
const waf = { id: "waf", name: "WAF-AWS", section: "Security", tasks: [{ activity: "waiting-on-you" }] };
const automations = [{ botId: "dns", name: "Zoho support tickets sync" }];

describe("botFound", () => {
  it("finds a bot by the names of its automations", () => {
    for (const query of ["zoho", "Support", "ticket", "tickets zoho"]) expect(botFound(dns, query, automations)).toBe(true);
    expect(botFound(site, "zoho", automations)).toBe(false);
  });

  it("finds a bot by its name, job words and department", () => {
    expect(botFound(dns, "infra")).toBe(true);
    expect(botFound(site, "grammar")).toBe(true);
    expect(botFound(dns, "devops")).toBe(true);
    expect(botFound(site, "devops")).toBe(false);
  });

  it("matches the start of words, every word typed", () => {
    expect(botFound(site, "rev")).toBe(true);
    expect(botFound(site, "eview")).toBe(false);
    expect(botFound(site, "site dns")).toBe(false);
  });
});

describe("botMatches", () => {
  it("keeps unread bots for Unread, and for Needs you exactly the bots the Needs you list names", () => {
    const bots = [dns, site, waf];
    expect(bots.filter((bot) => botMatches(bot, "unread")).map((bot) => bot.id)).toEqual(["site"]);
    expect(bots.filter((bot) => botMatches(bot, "needs-you")).map((bot) => bot.id)).toEqual([]);
    expect(bots.filter((bot) => botMatches(bot, "needs-you", new Set(["dns", "waf"]))).map((bot) => bot.id)).toEqual(["dns", "waf"]);
  });
});

describe("hiddenRowsCss", () => {
  const bots = [dns, site, waf];

  it("is empty with no filter and no search", () => {
    expect(hiddenRowsCss(bots, { filter: "all", query: "" })).toBe("");
  });

  it("hides other bots, tiles included, and departments left empty", () => {
    const css = hiddenRowsCss(bots, { filter: "all", query: "zoho", automations });
    expect(shownBots(bots, { filter: "all", query: "zoho", automations }).map((bot) => bot.id)).toEqual(["dns"]);
    expect(css).toContain('[data-sidebar-bot-row="site"]');
    expect(css).toContain('[data-sidebar-tile][data-sidebar-bot-row="waf"]');
    expect(css).not.toContain('"dns"]');
    expect(css).toContain('[data-sidebar-section-id="section:Security"]');
    expect(css).not.toContain('section:Devops');
  });

  it("never writes an unexpected id or department name into a rule", () => {
    const css = hiddenRowsCss([{ id: 'x"] { color: red } [y', section: 'a"] {}' }], { filter: "unread", query: "" });
    expect(css).not.toContain("color: red");
    expect(css).toContain('section:a\\"] {}"]');
  });
});
