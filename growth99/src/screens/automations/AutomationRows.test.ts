import { describe, expect, it } from "vitest";

import type { Automation } from "@/lib/automations";
import { FIX_LABEL, plainReason, whenText } from "./automation-row-model";

const automation = (schedule: Automation["schedule"] = { type: "daily", time: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] }) =>
  ({ kind: "schedule", id: "a", name: "A", botId: "b", instructions: "", enabled: true, schedule, nextRunAt: null, runs: [] }) as Automation;

describe("automation rows", () => {
  it("words upstream's reason and fix the way the design does", () => {
    expect(plainReason("It's out of credit or hit a usage limit.")).toBe("Out of credit or hit a usage limit");
    expect(FIX_LABEL.run).toBe("Run again");
    expect(FIX_LABEL.usage).toBe("Check usage");
  });

  it("keeps the minutes of a daily time", () => {
    expect(whenText(automation())).toMatch(/9:00/);
  });
});
