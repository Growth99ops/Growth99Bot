import { describe, expect, it } from "vitest";

import { chatDayStamp, formatDay, formatWhen } from "./when";

const at = (text: string) => new Date(text).getTime();
const now = at("2026-12-03T18:30:00");
const en = { now, locale: "en-US" };

describe("formatWhen", () => {
  it("names today and yesterday with a comma before the time", () => {
    expect(formatWhen(at("2026-12-03T18:10:00"), en)).toBe("Today, 6:10 PM");
    expect(formatWhen(at("2026-12-02T02:11:00"), en)).toBe("Yesterday, 2:11 AM");
  });

  it("writes the month and day of older moments", () => {
    expect(formatWhen(at("2026-12-01T02:10:00"), en)).toBe("Dec 1, 2:10 AM");
    expect(formatWhen(at("2025-12-01T00:10:00"), en)).toBe("Dec 1, 2025, 12:10 AM");
  });

  it("never joins letters to digits", () => {
    for (const moment of ["2026-12-03T00:05:00", "2026-12-02T23:59:00", "2026-11-12T12:10:00"]) {
      expect(formatWhen(at(moment), en)).not.toMatch(/[A-Za-z]\d|\d[A-Za-z]/);
    }
  });

  it("is empty for a missing moment", () => {
    expect(formatWhen(0, en)).toBe("");
    expect(formatWhen(Number.NaN, en)).toBe("");
  });

  it("gives the day alone", () => {
    expect(formatDay(at("2026-12-03T01:00:00"), en)).toBe("Today");
    expect(formatDay(at("2026-11-20T01:00:00"), en)).toBe("Nov 20");
  });
});

describe("chatDayStamp", () => {
  const today = Date.UTC(2026, 11, 3) / 86_400_000;
  it("writes English day lines with the shared format", () => {
    expect(chatDayStamp(at("2026-12-02T02:11:00"), today, () => "upstream", "en-US")).toMatch(/^Yesterday, 2:11\sAM$/);
  });
  it("keeps upstream's words in other languages", () => {
    expect(chatDayStamp(at("2026-12-02T02:11:00"), today, () => "upstream", "de")).toBe("upstream");
  });
});
