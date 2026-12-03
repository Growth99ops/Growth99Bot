import { describe, expect, it } from "vitest";

import { uiStrings } from "../testing/ui-strings";
import { bannedIn } from "../testing/vocabulary";

/** Files whose text shows only in Advanced mode or a Details disclosure, where the technical words are fine. */
const ADVANCED_ONLY: Record<string, string> = {
  "growth99/src/pool/AccountPool.tsx": "Settings → AI, an Advanced mode page",
  "growth99/src/MemberAiAccounts.tsx": "Settings → AI, an Advanced mode page",
};

/** Owner-approved wording (owner QA P-2). */
const KEPT_AS_WRITTEN = new Set(["Say it in plain words. The bot works out the schedule."]);

/** Banned words still in other areas' text, per file. A count may only go down; fix the text, then lower the number. */
const NOT_YET_REWORDED: Record<string, number> = {
  // "Turn ${name} on/off": the verb, which the pattern cannot see through the placeholders.
  "growth99/src/screens/automations/AutomationRows.tsx": 1,
  // The per-bot Runs list the brief itself names (§6.3, M-9).
  "growth99/src/screens/team-apps-usage/ChatLists.tsx": 3,
  "growth99/src/screens/team-apps-usage/Growth99ChatHead.tsx": 1,
  // Token counts, shown only when Advanced mode leaves the Usage page out of its plain view.
  "growth99/src/screens/team-apps-usage/Growth99UsagePage.tsx": 6,
  "growth99/src/screens/team-apps-usage/AccountLimits.tsx": 5,
};

describe("plain words in the main UI (owner QA m-2, §6.7)", () => {
  const found = uiStrings()
    .filter((text) => !ADVANCED_ONLY[text.file] && !KEPT_AS_WRITTEN.has(text.text))
    .flatMap((text) => bannedIn(text.text).map((banned) => ({ ...text, banned })));

  it("reads the UI text it checks", () => {
    expect(uiStrings().length).toBeGreaterThan(300);
  });

  it("keeps banned words out of Growth99's text", () => {
    const byFile = new Map<string, string[]>();
    for (const hit of found) byFile.set(hit.file, [...(byFile.get(hit.file) ?? []), `${hit.file}:${hit.line} "${hit.banned.word}" (say "${hit.banned.instead}"): ${hit.text}`]);
    const problems = [...byFile].flatMap(([file, hits]) => hits.length > (NOT_YET_REWORDED[file] ?? 0) ? hits : []);
    expect(problems).toEqual([]);
  });
});

describe("the banned-word patterns", () => {
  it("tell the noun from the verb", () => {
    const words = (text: string) => bannedIn(text).map((banned) => banned.word);
    expect(words("Turn it on")).toEqual([]);
    expect(words("Turn one department's off")).toEqual([]);
    expect(words("Run now")).toEqual([]);
    expect(words("Next run")).toEqual(["run (noun)"]);
    expect(words("3 turns this period")).toEqual(["turn"]);
    expect(words("Jobs your bots run on a schedule")).toEqual(["job", "schedule (noun)"]);
    expect(words("Every day at 9:00 AM")).toEqual([]);
    expect(words("Open the thread")).toEqual(["thread"]);
  });
});
