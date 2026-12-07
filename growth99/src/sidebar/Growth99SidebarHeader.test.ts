import { describe, expect, it } from "vitest";

import { botMatches, hiddenRowsCss } from "./Growth99SidebarHeader";

const bots = [
  { id: "a", tasks: [{ activity: "waiting-on-you" }], busy: true },
  { id: "b", tasks: [{ activity: "waiting-on-you" }] },
  { id: "c" },
  { id: "d", busy: true },
];

describe("bot list filters", () => {
  it("keeps waiting bots for Needs you and busy bots for Working", () => {
    expect(bots.filter((bot) => botMatches(bot, "needs-you")).map((bot) => bot.id)).toEqual(["a", "b"]);
    expect(bots.filter((bot) => botMatches(bot, "working")).map((bot) => bot.id)).toEqual(["a", "d"]);
    expect(bots.every((bot) => botMatches(bot, "all"))).toBe(true);
  });

  it("hides the other rows, tiles included, and nothing for All", () => {
    const css = hiddenRowsCss(bots, "working");
    expect(css).toContain('[data-sidebar-bot-row="b"]');
    expect(css).toContain('[data-sidebar-tile][data-sidebar-bot-row="c"]');
    expect(css).not.toContain('"a"');
    expect(hiddenRowsCss(bots, "all")).toBe("");
  });

  it("leaves an unexpected id out of the rule instead of writing it into CSS", () => {
    expect(hiddenRowsCss([{ id: 'x"] { color: red } [y' }], "working")).toBe("");
  });
});
