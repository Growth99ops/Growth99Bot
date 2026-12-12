import { describe, expect, it } from "vitest";

import { botMatches } from "./Growth99SidebarHeader";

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

  it("combines name, role or department with status", () => {
    const bot = { id: "a", name: "Monitor", title: "Reporting", section: "Infra", busy: true };
    for (const query of ["mon", "report", "infra"]) expect(botMatches(bot, "working", query)).toBe(true);
    expect(botMatches(bot, "working", "other")).toBe(false);
    expect(botMatches(bot, "unread", "infra")).toBe(false);
  });

  it("excludes archived waits and uses the row's unread rules", () => {
    expect(botMatches({ id: "a", unread: true }, "unread")).toBe(true);
    const bot = { id: "a", tasks: [{ archivedAt: 1, activity: "waiting-on-you", unread: true }, { unread: true, routineRunId: "run" }] };
    expect(botMatches(bot, "needs-you")).toBe(false);
    expect(botMatches(bot, "unread")).toBe(false);
    expect(botMatches({ id: "a", tasks: [{ unread: true }] }, "unread")).toBe(true);
  });
});
