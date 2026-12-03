import { describe, expect, it } from "vitest";

import { runLineText } from "./ChatAutomationLine";

describe("an automation in chat history", () => {
  it("is one read-only line saying how it went", () => {
    expect(runLineText("completed")).toEqual({ lead: "Automation ran", result: "Done ✓" });
    expect(runLineText("failed")).toEqual({ lead: "Automation ran", result: "Failed ✗" });
    expect(runLineText("running")).toEqual({ lead: "Automation is working", result: "Working…" });
    expect(runLineText("queued", true)).toEqual({ lead: "Automation is working", result: "Waiting to start" });
    expect(runLineText("waiting")).toEqual({ lead: "Automation is waiting", result: "Waiting for you" });
  });
});
