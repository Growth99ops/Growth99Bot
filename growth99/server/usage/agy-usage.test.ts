import { describe, expect, it } from "vitest";
import { agyUsageArgs, groupLabel, parseAgyUsage, resetOf } from "./agy-usage.ts";

const JSON_OUTPUT = JSON.stringify({
  status: "SUCCESS",
  command: {
    name: "usage",
    data: {
      description: "Account quota usage",
      groups: [
        {
          name: "Gemini Models",
          description: "Models within this group: Gemini 3.8 Pro, Gemini 3.8 Flash",
          buckets: [
            { id: "gemini-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0.93, reset_time: "2026-12-10T06:12:51Z" },
            { id: "gemini-5h", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: 1, reset_time: "2026-12-05T14:33:03Z" },
          ],
        },
        {
          name: "Claude and GPT models",
          buckets: [
            { id: "third-party-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0, reset_time: "2026-12-09T01:00:00Z" },
            { id: "third-party-5h", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" },
          ],
        },
      ],
    },
  },
});

const TEXT_OUTPUT = [
  "Gemini Models\tWeekly Limit Remaining\t93%\t2026-12-10T06:12:51Z",
  "Gemini Models\tFive Hour Limit Remaining\t100%\t1970-01-01T00:00:00Z",
  "Claude and GPT models\tWeekly Limit Remaining\t6%\t2026-12-09T01:00:00Z",
].join("\n");

describe("agy usage", () => {
  it("reads each group's buckets as what is left, 5-hour first", () => {
    const usage = parseAgyUsage(JSON_OUTPUT);
    expect(usage.ok).toBe(true);
    if (!usage.ok) return;
    expect(usage.windows.fiveHour.available).toBe(false);
    expect(usage.windows.weekly.available).toBe(false);
    expect(usage.windows.models).toEqual([
      {
        name: "Gemini",
        windows: [
          { label: "5-hour", remainingPercent: 100, usedPercent: 0, resetsAt: "2026-12-05T14:33:03.000Z" },
          { label: "Weekly", remainingPercent: 93, usedPercent: 7, resetsAt: "2026-12-10T06:12:51.000Z" },
        ],
      },
      {
        name: "Claude and GPT",
        windows: [
          { label: "5-hour", remainingPercent: 100, usedPercent: 0, resetsAt: null },
          { label: "Weekly", remainingPercent: 0, usedPercent: 100, resetsAt: "2026-12-09T01:00:00.000Z" },
        ],
      },
    ]);
  });

  it("reads the text form's tab-separated lines", () => {
    const usage = parseAgyUsage(TEXT_OUTPUT);
    expect(usage.ok && usage.windows.models.map((model) => [model.name, model.windows.map((line) => [line.label, line.remainingPercent, line.resetsAt])])).toEqual([
      ["Gemini", [["5-hour", 100, null], ["Weekly", 93, "2026-12-10T06:12:51.000Z"]]],
      ["Claude and GPT", [["Weekly", 6, "2026-12-09T01:00:00.000Z"]]],
    ]);
  });

  it("treats a 1970 reset as untouched: full, nothing to reset", () => {
    expect(resetOf("1970-01-01T00:00:00Z")).toBeNull();
    expect(resetOf("not a time")).toBeNull();
    expect(resetOf("2026-12-10T06:12:51Z")).toBe("2026-12-10T06:12:51.000Z");
  });

  it("tells a signed-out account from an unreadable answer", () => {
    expect(parseAgyUsage("Error: Please sign in to view account usage. Launch the CLI without arguments to sign in.\n"))
      .toMatchObject({ ok: false, reason: "signed-out" });
    expect(parseAgyUsage(JSON.stringify({ status: "ERROR", error: "Authentication required" }))).toMatchObject({ ok: false, reason: "signed-out" });
    expect(parseAgyUsage("flags provided but not defined: -gemini_dir")).toMatchObject({ ok: false, reason: "unreadable" });
    expect(parseAgyUsage("")).toMatchObject({ ok: false, reason: "unreadable" });
    expect(parseAgyUsage(JSON.stringify({ status: "SUCCESS", command: { data: { groups: [] } } }))).toMatchObject({ ok: false, reason: "unreadable" });
  });

  it("names groups without their trailing 'models'", () => {
    expect(groupLabel("Gemini Models")).toBe("Gemini");
    expect(groupLabel("Claude and GPT models")).toBe("Claude and GPT");
    expect(groupLabel("Image generation")).toBe("Image generation");
  });

  it("points the CLI at the account's own profile, as its turns use", () => {
    expect(agyUsageArgs("/data/providers/antigravity/abc")).toEqual(["--gemini_dir=/data/providers/antigravity/abc", "--app_data_dir=antigravity-acp", "usage", "--json"]);
  });
});
