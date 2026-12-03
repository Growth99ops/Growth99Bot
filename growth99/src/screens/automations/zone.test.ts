import { describe, expect, it } from "vitest";

import { moveQuestion } from "./MoveConfirm";
import { dailyInstants, movedDaily, viewerDaily, viewerSchedule, zonedInstant, zoneLabel } from "./zone";
import { zoneNoteText } from "./ZoneNote";

const NOW = Date.UTC(2026, 11, 3, 12, 0);

describe("one time zone for automation times", () => {
  it("reads a server-clock time on the viewer's clock: 12:00 AM UTC is 5:30 AM India time", () => {
    expect(viewerDaily("00:00", [0, 1, 2, 3, 4, 5, 6], "UTC", "Asia/Kolkata", NOW)).toEqual({ time: "05:30", weekdays: [0, 1, 2, 3, 4, 5, 6] });
    expect(viewerDaily("20:00", [1], "UTC", "Asia/Kolkata", NOW)).toEqual({ time: "01:30", weekdays: [2] });
    expect(viewerDaily("09:00", [1], "Asia/Kolkata", "Asia/Kolkata", NOW)).toEqual({ time: "09:00", weekdays: [1] });
  });

  it("reads a simple cron in its own zone: 4:00 UTC is 9:30 AM India time", () => {
    expect(viewerSchedule({ type: "cron", expression: "0 4 * * *", timeZone: "UTC" }, null, "Asia/Kolkata", NOW)).toMatchObject({ type: "daily", time: "09:30" });
    expect(viewerSchedule({ type: "cron", expression: "*/5 9-17 * * 1-5", timeZone: "UTC" }, null, "Asia/Kolkata", NOW)).toMatchObject({ type: "cron" });
  });

  it("finds the instants of a daily schedule and moves one in the server's clock", () => {
    const at = zonedInstant({ year: 2026, month: 12, day: 3 }, "00:00", "UTC");
    expect(at).toBe(Date.UTC(2026, 11, 3));
    expect(zonedInstant({ year: 2026, month: 12, day: 3 }, "09:00", "Asia/Kolkata")).toBe(Date.UTC(2026, 11, 3, 3, 30));
    expect(dailyInstants("00:00", [4], Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 8), "UTC")).toEqual([Date.UTC(2026, 11, 3)]);
    expect(movedDaily({ weekdays: [4] }, Date.UTC(2026, 11, 3), Date.UTC(2026, 11, 4, 4, 30), "UTC")).toEqual({ type: "daily", time: "04:30", weekdays: [5] });
  });

  it("names the zone and asks before a move", () => {
    expect(zoneLabel("Asia/Kolkata")).toBe("India time");
    expect(zoneLabel("UTC")).toBe("UTC");
    expect(moveQuestion({ name: "Audit", schedule: { type: "once", at: NOW }, at: NOW, serverZone: null }, "India time")).toMatch(/^Move “Audit” to .+ India time\?$/);
    expect(zoneNoteText(null, "Asia/Kolkata")).toBe("All times India time.");
    expect(zoneNoteText("UTC", "Asia/Kolkata", NOW)).toMatch(/^Times you set here are the server’s clock \(UTC\): 9:00 AM here is .+ India time\.$/);
  });
});
