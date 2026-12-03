import { describe, expect, it } from "vitest";

import { automationStatus, type Automation } from "@/lib/automations";
import type { RoutineRun } from "@/lib/routines";
import { kindPasses, lastRunOf, nextRunText, sortAutomations } from "./automation-row-model";

const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const run = (status: RoutineRun["status"], fields: Partial<RoutineRun> = {}) =>
  ({ id: `${status}-${Math.random()}`, routineId: "a", status, createdAt: NOW - 3_600_000, startedAt: NOW - 3_600_000, ...fields }) as RoutineRun;
const automation = (fields: Partial<Automation> = {}) =>
  ({ kind: "schedule", id: "a", name: "A", botId: "b", instructions: "", enabled: true, schedule: { type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] }, nextRunAt: null, runs: [], ...fields }) as Automation;

describe("automation row", () => {
  it("names how the last run went", () => {
    expect(lastRunOf(automation(), NOW)).toMatchObject({ tone: "neutral", label: "Not yet", when: "" });
    expect(lastRunOf(automation({ runs: [run("completed", { output: "All good" })] }), NOW)).toMatchObject({ tone: "success", label: "Done", text: "All good" });
    expect(lastRunOf(automation({ runs: [run("failed", { error: "Boom" })] }), NOW)).toMatchObject({ tone: "danger", label: "Failed" });
    expect(lastRunOf(automation({ runs: [run("running")] }), NOW)).toMatchObject({ tone: "accent", label: "Working" });
  });

  it("says when it runs next, or why it will not", () => {
    const paused = automation({ enabled: false });
    expect(nextRunText(paused, automationStatus(paused, NOW), NOW)).toBe("Paused");
    const webhook = automation({ kind: "webhook", schedule: undefined });
    expect(nextRunText(webhook, automationStatus(webhook, NOW), NOW)).toBe("Each time it’s called");
    const due = automation({ nextRunAt: new Date(2026, 11, 4, 9, 0).getTime() });
    expect(nextRunText(due, automationStatus(due, NOW), NOW)).toMatch(/^Tomorrow/);
  });

  it("sorts automations into the list's tabs", () => {
    const failing = automation({ runs: [run("failed"), run("failed")] });
    expect(kindPasses(failing, "attention")).toBe(true);
    expect(kindPasses(automation(), "attention")).toBe(false);
    expect(kindPasses(automation({ kind: "app" }), "triggered")).toBe(true);
    expect(kindPasses(automation({ kind: "webhook" }), "scheduled")).toBe(false);
    expect(kindPasses(automation({ kind: "webhook" }), "all")).toBe(true);
  });

  it("sorts by name, next time and last result", () => {
    const list = [
      automation({ id: "b", name: "beta", nextRunAt: 3, runs: [run("completed")] }),
      automation({ id: "a", name: "Alpha", nextRunAt: null, runs: [run("failed")] }),
      automation({ id: "c", name: "gamma", nextRunAt: 1, runs: [] }),
    ];
    expect(sortAutomations(list, "name").map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(sortAutomations(list, "next").map((item) => item.id)).toEqual(["c", "b", "a"]);
    expect(sortAutomations(list, "result", () => null, NOW).map((item) => item.id)).toEqual(["a", "c", "b"]);
  });

  it("says Not until fixed for an automation paused for a fix", () => {
    const paused = automation({ enabled: false });
    const fix = { label: "Add credit", action: "add-credit", kind: "credit", reason: "", error: "", paused: true, fixed: false } as const;
    expect(nextRunText(paused, automationStatus(paused, NOW), NOW, fix)).toBe("Not until fixed");
  });
});
