import { describe, expect, it } from "vitest";

import type { Bot } from "@/state/store";
import { archivableBot, memoryLine, memoryNoteCount, namesMatch, routinesLine, threadsLine } from "./bot-footprint";
import { modelNote } from "./model-catalog";
import { botPurpose, withMention } from "./new-chat";
import { v6PanelTabs } from "./panel-tabs";

const bot = (id: string, patch: Partial<Bot> = {}) => ({ id, name: id, hidden: false, ...patch }) as Bot;

describe("deleting a bot", () => {
  it("counts a memory note per bullet of MEMORY.md", () => {
    expect(memoryNoteCount("# Memory\n- likes tea\n* uses Clarity\n\nplain line\n  + nested note\n-\n")).toBe(3);
  });

  it("says what is lost in plain words", () => {
    expect(threadsLine(0)).toBe("None");
    expect(threadsLine(1)).toBe("1 thread");
    expect(threadsLine(14)).toBe("14 threads");
    expect(routinesLine(1)).toBe("1, it stops");
    expect(routinesLine(2)).toBe("2, both stop");
    expect(routinesLine(5)).toBe("5, all stop");
    expect(memoryLine({ notes: 9, skills: 1 })).toBe("9 notes, 1 skill");
    expect(memoryLine({ notes: null, skills: null })).toBe("…");
  });

  it("asks for the name, whatever its case and spaces", () => {
    expect(namesMatch(" ted bot 2 ", "Ted Bot 2")).toBe(true);
    expect(namesMatch("Ted Bot", "Ted Bot 2")).toBe(false);
    expect(namesMatch("", " ")).toBe(false);
  });

  it("offers archiving only where upstream allows it", () => {
    const bots = [bot("a"), bot("b"), bot("place", { defaultBot: {} as NonNullable<Bot["defaultBot"]> }), bot("chief", { chiefOfStaff: true })];
    expect(archivableBot(bots, "a")?.id).toBe("a");
    expect(archivableBot(bots, "place")).toBeUndefined();
    expect(archivableBot(bots, "chief")?.id).toBe("chief");
    expect(archivableBot([bot("a"), bot("b", { hidden: true })], "a")).toBeUndefined();
  });
});

describe("the model menu's notes", () => {
  it("tags known model families and leaves the rest bare", () => {
    expect(modelNote("claude-opus-5-5", "Opus 5.5")?.tag).toBe("Most capable");
    expect(modelNote("claude-sonnet-5-5", "Sonnet 5.5")?.tag).toBe("Recommended");
    expect(modelNote("gemini-3.8-flash", "Gemini 3.8 Flash")?.tag).toBe("Fast");
    expect(modelNote("my-local-model", "My model")).toBeNull();
  });
});

describe("a new chat", () => {
  it("puts the picked bot's name first, in place of the one picked before", () => {
    const names = ["Ted Bot 2", "Ted", "Site Review"];
    expect(withMention("", "Site Review", names)).toBe("@Site Review ");
    expect(withMention("@Site Review check the page", "Ted Bot 2", names)).toBe("@Ted Bot 2 check the page");
    expect(withMention("@Ted Bot 2 check", null, names)).toBe("check");
    expect(withMention("@someone else hi", "Ted", names)).toBe("@Ted @someone else hi");
  });

  it("says what each bot is for", () => {
    expect(botPurpose({ name: "A", title: "Add a DNS record", description: "" })).toBe("Add a DNS record");
    expect(botPurpose({ name: "A", title: "", description: "Checks the firewall. Then reports." })).toBe("Checks the firewall.");
    expect(botPurpose({ name: "A", title: " ", description: "" })).toBe("Ask A to take something on");
  });
});

describe("the bot's screen tabs", () => {
  it("leaves upstream's tabs alone outside the Growth99 skins", () => {
    expect(v6PanelTabs(["computer", "browser", "data", "files"])).toEqual(["computer", "browser", "data", "files"]);
  });
});
