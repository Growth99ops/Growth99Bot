import { describe, expect, it } from "vitest";

import { automationStatus, type Automation } from "@/lib/automations";
import type { RoutineRun } from "@/lib/routines";
import { agoText, durationText, groupOf, kindPasses, lastRunOf, needsYouSentence, nextRunText, runStrip, searchPasses, whenText } from "./automation-row-model";

const NOW = new Date(2026, 11, 3, 12, 0).getTime();
let serial = 0;
const run = (status: RoutineRun["status"], fields: Partial<RoutineRun> = {}) =>
  ({ id: `${status}-${serial++}`, routineId: "a", status, createdAt: NOW - 3_600_000, startedAt: NOW - 3_600_000, ...fields }) as RoutineRun;
const automation = (fields: Partial<Automation> = {}) =>
  ({ kind: "schedule", id: "a", name: "A", botId: "b", instructions: "", enabled: true, schedule: { type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] }, nextRunAt: null, runs: [], ...fields }) as Automation;
const last = (subject: Automation, pausedAt?: number) => lastRunOf(subject, automationStatus(subject, NOW), pausedAt, NOW);

describe("automation row", () => {
  it("names how the last run went, the way the design does", () => {
    expect(last(automation())).toEqual({ tone: "neutral", text: "Not run yet" });
    expect(last(automation({ runs: [run("completed", { finishedAt: NOW - 38 * 60_000 })] }))).toEqual({ tone: "accent", text: "Finished 38 minutes ago" });
    expect(last(automation({ runs: [run("running")] }))).toEqual({ tone: "accent", text: "Running now" });
    const failing = automation({ runs: [run("failed", { error: "Model is not available." }), run("failed"), run("failed")] });
    expect(last(failing)).toEqual({ tone: "danger", text: "Didn’t finish 3 times" });
    expect(last(automation({ runs: [run("failed", { error: "Insufficient credit" })] }))).toEqual({ tone: "danger", text: "Out of credit" });
    expect(last(automation({ enabled: false }), new Date(2026, 11, 1).getTime())).toEqual({ tone: "neutral", text: "Paused on December 1" });
  });

  it("says when things happened in plain words", () => {
    expect(agoText(NOW - 47 * 60_000, NOW)).toBe("47 minutes ago");
    expect(agoText(new Date(2026, 11, 3, 9, 5).getTime(), NOW)).toMatch(/^today, 9:05/);
    expect(agoText(new Date(2026, 10, 30, 9).getTime(), NOW)).toBe("on Monday");
    expect(durationText({ startedAt: 0, finishedAt: 52_000 })).toBe("52s");
    expect(durationText({ startedAt: 0, finishedAt: 190_000 })).toBe("3m 10s");
  });

  it("groups rows as Needs you, Running fine and Paused", () => {
    expect(groupOf(automationStatus(automation({ runs: [run("failed"), run("failed")] }), NOW))).toBe("needs-you");
    expect(groupOf(automationStatus(automation(), NOW))).toBe("fine");
    expect(groupOf(automationStatus(automation({ enabled: false }), NOW))).toBe("paused");
  });

  it("explains a repeating failure with its reason", () => {
    const failing = automation({ runs: [run("failed", { error: "Model not available." }), run("failed")] });
    expect(needsYouSentence(failing, automationStatus(failing, NOW))).toMatch(/^It didn’t finish the last 2 runs\. /);
  });

  it("draws the last runs oldest first and reads them aloud", () => {
    const runs = [run("failed"), run("failed"), run("completed"), run("completed"), run("completed")];
    const strip = runStrip(automation({ runs }))!;
    expect(strip.marks).toEqual(["ok", "ok", "ok", "failed", "failed"]);
    expect(strip.title).toBe("Last 5 runs");
    expect(strip.summary).toBe("3 finished, 2 didn’t");
    expect(strip.label).toBe("3 of the last 5 runs finished, the last 2 did not");
    expect(runStrip(automation())).toBeNull();
  });

  it("says when it runs next, or why it will not", () => {
    const paused = automation({ enabled: false });
    expect(nextRunText(paused, automationStatus(paused, NOW), NOW)).toBe("Paused");
    const webhook = automation({ kind: "webhook", schedule: undefined });
    expect(nextRunText(webhook, automationStatus(webhook, NOW), NOW)).toBe("Each time it’s called");
    expect(whenText(webhook)).toBe("When another app calls it");
    const due = automation({ nextRunAt: new Date(2026, 11, 4, 9, 0).getTime() });
    expect(nextRunText(due, automationStatus(due, NOW), NOW)).toMatch(/^Tomorrow, /);
  });

  it("filters by kind and by the search words", () => {
    const failing = automation({ runs: [run("failed"), run("failed")] });
    expect(kindPasses(failing, "attention")).toBe(true);
    expect(kindPasses(automation(), "attention")).toBe(false);
    expect(kindPasses(automation({ kind: "app" }), "triggered")).toBe(true);
    expect(kindPasses(automation({ kind: "webhook" }), "scheduled")).toBe(false);
    expect(searchPasses(automation({ name: "Check Zoho Desk for DNS tickets" }), "Infra DNS Bot", "zoho infra")).toBe(true);
    expect(searchPasses(automation({ name: "Check Zoho Desk" }), "Infra", "github")).toBe(false);
  });
});
