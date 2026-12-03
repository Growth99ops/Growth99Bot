import { describe, expect, it } from "vitest";

import type { Automation } from "@/lib/automations";
import type { RoutineRun } from "@/lib/routines";
import { whenText } from "./automation-row-model";
import { statusHeadline } from "./AutomationRows";

const failed = (id: string) => ({ id, status: "failed", error: "Model is not available." }) as unknown as RoutineRun;
const automation = (runs: RoutineRun[], schedule: Automation["schedule"] = { type: "daily", time: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] }) =>
  ({ kind: "schedule", id: "a", name: "A", botId: "b", instructions: "", enabled: true, schedule, nextRunAt: null, runs }) as Automation;

describe("automation rows", () => {
  it("words a failure streak and an owner's fix the way the design does", () => {
    expect(statusHeadline(automation([failed("1"), failed("2"), failed("3")]), { state: "needs-you", fix: "run", reason: "It didn't finish the last 3 times." })).toBe("Didn’t finish the last 3 times");
    expect(statusHeadline(automation([failed("1")]), { state: "needs-you", fix: "usage", reason: "It's out of credit or hit a usage limit." })).toBe("Out of credit or hit a usage limit");
  });

  it("keeps the minutes of a daily time", () => {
    expect(whenText(automation([]))).toMatch(/9:00/);
  });
});
