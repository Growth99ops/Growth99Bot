import { describe, expect, it } from "vitest";
import { hiddenGroupChatsCss, parseHiddenGroupChats } from "./group-chat-visibility";

const groups = [
  { id: "g1", defaultKind: "department" as const, section: "DevOps" },
  { id: "g2", defaultKind: "department" as const, section: "Infra" },
  { id: "g3", defaultKind: "team" as const },
  { id: "g4", section: "DevOps" },
];

describe("hiddenGroupChatsCss", () => {
  it("hides nothing by default", () => {
    expect(hiddenGroupChatsCss({ all: false, departments: [] }, groups)).toBe("");
  });

  it("hides one department's group chat and its placeholder only", () => {
    const css = hiddenGroupChatsCss({ all: false, departments: ["DevOps"] }, groups);
    expect(css).toContain('[data-default-group="DevOps"]');
    expect(css).toContain('[data-sidebar-group-row="g1"]');
    expect(css).not.toContain('"g2"');
    expect(css).not.toContain('"g3"');
    expect(css).not.toContain('"g4"');
  });

  it("hides every default group chat, Everyone and the menu item when all are off", () => {
    const css = hiddenGroupChatsCss({ all: true, departments: [] }, groups);
    for (const id of ["g1", "g2", "g3"]) expect(css).toContain(`"${id}"`);
    expect(css).not.toContain('"g4"');
    expect(css).toContain("[data-team-default-group]");
  });
});

describe("parseHiddenGroupChats", () => {
  it("reads the server's answer and ignores anything else", () => {
    expect(parseHiddenGroupChats({ all: true, departments: ["A", 3] })).toEqual({ all: true, departments: ["A"] });
    expect(parseHiddenGroupChats(undefined)).toEqual({ all: false, departments: [] });
  });
});
