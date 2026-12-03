import { describe, expect, it } from "vitest";

import { displayText, plainText, tidyTranscript } from "./plain-text";

const HASH = "a".repeat(64);

describe("displayText", () => {
  it("shows an attached file by its name", () => {
    expect(displayText('<attached-file path="/data/.openmausbot/attachments/abc/report.pdf" />')).toBe("Attached file: report.pdf");
    expect(displayText('See <attached-file path="/x/y/notes.txt">body</attached-file> now')).toBe("See Attached file: notes.txt now");
  });

  it("names a bare server path after its file, still linking to it", () => {
    expect(displayText("Saved to /data/.openmausbot/task-workspaces/b1/t1/out.csv today")).toBe("Saved to [out.csv](/data/.openmausbot/task-workspaces/b1/t1/out.csv) today");
    expect(plainText("Saved to /data/.openmausbot/task-workspaces/b1/t1/out.csv today")).toBe("Saved to out.csv today");
  });

  it("leaves links as written, so file links open the real path", () => {
    const link = "Report: [Q3 report.csv](/Users/maus/.openmausbot/workspaces/finance/Q3%20report.csv) and [SOUL.md](/x/SOUL.md)";
    expect(displayText(link)).toBe(link);
  });

  it("shortens long hashes and names SOUL.md plainly", () => {
    expect(displayText(`commit ${HASH}`)).toBe("commit aaaaaaa…");
    expect(displayText("I updated SOUL.md and NOTES.md")).toBe("I updated its instructions and NOTES.md");
  });

  it("keeps a disclosure's summary and drops its tags", () => {
    const shown = displayText("<details><summary>66 blocked</summary>\nlist</details>");
    expect(shown).not.toContain("<");
    expect(shown).toContain("**66 blocked**");
  });

  it("leaves code as it is", () => {
    expect(displayText("Run `cat SOUL.md` then:\n```\nls /data/.openmausbot/x\n```\nDone in SOUL.md")).toBe("Run `cat SOUL.md` then:\n```\nls /data/.openmausbot/x\n```\nDone in its instructions");
  });

  it("leaves ordinary text alone", () => {
    expect(displayText("Plain **bold** answer with a link https://example.com/a.md")).toBe("Plain **bold** answer with a link https://example.com/a.md");
  });
});

describe("plainText", () => {
  it("has none of the marks the main views must not show", () => {
    const text = plainText(`## Done\n**66 blocked** in <details><summary>x</summary></details> /data/.openmausbot/a/b.md ${HASH} SOUL.md`);
    for (const mark of ["<", "**", "/data/", HASH, "SOUL.md", "##"]) expect(text).not.toContain(mark);
  });
});

describe("tidyTranscript", () => {
  const bot = (id: string, text: string) => ({ id, role: "bot" as const, kind: "text" as const, text });
  const user = (id: string, text: string) => ({ id, role: "user" as const, kind: "text" as const, text });

  it("shows a bot message repeated right after itself once", () => {
    const shown = tidyTranscript([user("1", "hi"), bot("2", "Done."), bot("3", "Done. "), user("4", "again"), bot("5", "Done.")], "WAF");
    expect(shown.map((line) => line.id)).toEqual(["1", "2", "4", "5"]);
  });

  it("greets with the bot's current name", () => {
    expect(tidyTranscript([bot("1", "Hi, I'm Sprout. What would you like me to do?")], "WAF-AWS")[0]!.text).toBe("Hi, I'm WAF-AWS. What would you like me to do?");
  });

  it("returns the same list when nothing changes", () => {
    const lines = [user("1", "a"), bot("2", "b")];
    expect(tidyTranscript(lines, "X")).toBe(lines);
  });
});
