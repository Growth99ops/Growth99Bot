import { describe, expect, it } from "vitest";

import type { RoutineRun } from "@/lib/routines";
import { automationFix, fixStateLabel } from "./automation-fix";

const failed = (error: string, fields: Partial<RoutineRun> = {}) => ({ id: "r", routineId: "a", status: "failed", error, createdAt: 1, ...fields }) as RoutineRun;
const automation = (enabled: boolean, runs: RoutineRun[]) => ({ kind: "schedule" as const, enabled, runs });
const record = (kind: "model" | "sign-in" | "credit") => ({ routineId: "a", runId: "r", kind, reason: "Why", error: "words", at: 1, model: { instanceId: "gemini", model: "gemini-3.8-flash" } });

describe("automation fix", () => {
  it("offers one button for a failure only the person can fix, and never Run now", () => {
    const fix = automationFix(automation(false, [failed("x")]), { record: record("model"), model: { instanceId: "gemini", model: "gemini-3.8-flash" } });
    expect(fix).toMatchObject({ label: "Pick a working model", action: "pick-model", paused: true, fixed: false });
    expect(fixStateLabel(fix!)).toBe("Paused — needs fix");
    expect(automationFix(automation(false, [failed("x")]), { record: record("sign-in") })).toMatchObject({ label: "Sign in again", action: "sign-in" });
    expect(automationFix(automation(false, [failed("x")]), { record: record("credit") })).toMatchObject({ label: "Add credit", action: "add-credit" });
  });

  it("offers Resume once the fix is done", () => {
    const moved = automationFix(automation(false, [failed("x")]), { record: record("model"), model: { instanceId: "claude", model: "claude-sonnet-5-5" } });
    expect(moved).toMatchObject({ label: "Resume", action: "resume", fixed: true });
    expect(fixStateLabel(moved!)).toBe("Paused — ready to resume");
    expect(automationFix(automation(false, [failed("x")]), { record: record("sign-in"), fixOpened: true, signedIn: true })).toMatchObject({ action: "resume" });
    expect(automationFix(automation(false, [failed("x")]), { record: record("sign-in"), fixOpened: true, signedIn: false })).toMatchObject({ action: "sign-in" });
    expect(automationFix(automation(false, [failed("x")]), { record: record("credit"), fixOpened: true })).toMatchObject({ action: "resume" });
  });

  it("reads the fix from the last run when the server kept no record, and none for a passing failure", () => {
    expect(automationFix(automation(true, [failed("Not logged in · Please run /login")]))).toMatchObject({ label: "Sign in again", paused: false });
    expect(automationFix(automation(true, [failed("API Error: 529 Overloaded")]))).toBeNull();
    expect(automationFix(automation(true, [failed("Model 'gemini-3.8-flash' is not available")]), { model: { instanceId: "claude", model: "claude-sonnet-5-5" } })).toBeNull();
    expect(automationFix({ kind: "webhook", enabled: false, runs: [failed("Not logged in")] }, { record: record("sign-in") })).toBeNull();
  });
});
