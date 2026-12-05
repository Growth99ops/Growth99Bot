import { describe, expect, it } from "vitest";

import { firstRunText, readTime, schedulePreview, tellsYouText } from "./schedule-preview";

// Thursday, December 3, 2026, noon.
const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const runs = (text: string) => schedulePreview(text, NOW)?.runs.replace(/, [^,]+ time$/, "");

describe("schedule preview", () => {
  it("reads the design's example: weekdays at 9 AM, first run next Monday", () => {
    const preview = schedulePreview("Every weekday at 9 AM, check the Zoho Desk queue for DNS tickets and tell me which ones are urgent.", NOW)!;
    expect(preview.runs).toMatch(/^Monday to Friday at 9:00 AM, .+ time$/);
    expect(firstRunText(preview.firstRun!)).toBe("Friday, December 4 at 9:00 AM");
  });

  it("reads days, times and intervals in plain words", () => {
    expect(runs("Every day at 6:30pm send me a summary")).toBe("Every day at 6:30 PM");
    expect(runs("every Monday at 10am, report on sales")).toBe("Every Monday at 10:00 AM");
    expect(runs("On Mondays and Thursdays at 8 am")).toBe("Mondays and Thursdays at 8:00 AM");
    expect(runs("every 4 hours check the queue")).toBe("Every 4 hours");
    expect(runs("hourly, look at the alerts")).toBe("Every hour");
    expect(runs("On the 1st of the month at 9am send the invoice digest")).toBe("The 1st of each month at 9:00 AM");
    expect(runs("When a webhook arrives, read the payload")).toBe("Each time another app calls it");
    expect(runs("Tomorrow at 9am remind me")).toBe("Once, tomorrow at 9:00 AM");
  });

  it("says nothing when the words name no clear schedule", () => {
    expect(schedulePreview("Every morning, summarise my inbox", NOW)).toBeNull();
    expect(schedulePreview("Check the queue", NOW)).toBeNull();
    expect(schedulePreview("", NOW)).toBeNull();
  });

  it("reads clock times", () => {
    expect(readTime("at 12 pm")).toEqual({ hours: 12, minutes: 0 });
    expect(readTime("at 12 am")).toEqual({ hours: 0, minutes: 0 });
    expect(readTime("at 14:45")).toEqual({ hours: 14, minutes: 45 });
    expect(readTime("in 5 minutes")).toBeNull();
  });

  it("adds what the person asked to be told about", () => {
    expect(tellsYouText("Tell me only when something is urgent.", "In the chat with Infra DNS Bot")).toBe("In the chat with Infra DNS Bot, only when something is urgent");
    expect(tellsYouText("Tell me about it", "In your brief")).toBe("In your brief");
  });
});
