import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAutomationHealth, healthFile, type HealthRoutine } from "./service.ts";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "g99-automation-health-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fixture(routines: HealthRoutine[]) {
  const updates: Array<{ id: string; enabled: boolean }> = [];
  const manager = {
    listRoutines: () => routines,
    update: (id: string, patch: { enabled: boolean }) => {
      updates.push({ id, ...patch });
      const routine = routines.find((candidate) => candidate.id === id);
      if (routine) routine.enabled = patch.enabled;
    },
  };
  const health = createAutomationHealth({
    dataDir: dir, routines: () => manager, botModel: () => ({ instanceId: "gemini", model: "gemini-3.8-flash" }), log: () => {}, later: (run) => run(), now: () => 1_000,
  });
  return { health, updates };
}

const failed = (routineId: string, error: string, errorCode?: string) => ({ id: `run-${routineId}`, routineId, status: "failed", error, ...(errorCode ? { errorCode } : {}) });

describe("automation health", () => {
  it("pauses on a model, sign-in or credit failure with upstream's pause, and keeps the reason", () => {
    const routines = [
      { id: "a", enabled: true, botId: "b1" },
      { id: "b", enabled: true, botId: "b1", modelSelection: { instanceId: "claude", model: "claude-nope" } },
      { id: "c", enabled: true, botId: "b1" },
    ];
    const { health, updates } = fixture(routines);
    health.runFailed(failed("a", "Model 'gemini-3.8-flash' is not available for the current authentication mode."));
    health.runFailed(failed("b", "This bot's AI is signed out. Sign in again in Settings → AI.", "routines.server.signedOut"));
    health.runFailed(failed("c", "Your credit balance is too low to access the Anthropic API."));
    expect(updates).toEqual([{ id: "a", enabled: false }, { id: "b", enabled: false }, { id: "c", enabled: false }]);
    expect(health.paused().map((record) => [record.routineId, record.kind, record.model?.model])).toEqual([
      ["a", "model", "gemini-3.8-flash"], ["b", "sign-in", "claude-nope"], ["c", "credit", "gemini-3.8-flash"],
    ]);
    expect(statSync(healthFile(dir)).mode & 0o777).toBe(0o600);
  });

  it("leaves an automation on when trying again can help, and ignores runs that did not fail", () => {
    const routines = [{ id: "a", enabled: true, botId: "b1" }];
    const { health, updates } = fixture(routines);
    health.runFailed(failed("a", "API Error: 529 Overloaded. This is a server-side issue, usually temporary."));
    health.runFailed(failed("a", "fetch failed: ECONNRESET"));
    health.runFailed({ id: "r", routineId: "a", status: "completed", error: "model not found" });
    expect(updates).toEqual([]);
    expect(health.paused()).toEqual([]);
  });

  it("does nothing for an automation already off, and forgets a record once it is turned back on", () => {
    const routines = [{ id: "a", enabled: false, botId: "b1" }, { id: "b", enabled: true, botId: "b1" }];
    const { health, updates } = fixture(routines);
    health.runFailed(failed("a", "Not logged in · Please run /login"));
    health.runFailed(failed("b", "Not logged in · Please run /login"));
    expect(updates).toEqual([{ id: "b", enabled: false }]);
    expect(health.paused()).toHaveLength(1);
    routines[1]!.enabled = true;
    expect(health.paused()).toEqual([]);
    expect(JSON.parse(readFileSync(healthFile(dir), "utf8")).paused).toEqual([]);
  });

  it("reads back what it saved, and a damaged file is no record", () => {
    const routines = [{ id: "a", enabled: true, botId: "b1" }];
    fixture(routines).health.runFailed(failed("a", "model_not_found"));
    expect(fixture(routines).health.paused()).toHaveLength(1);
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(healthFile(dir), "{ broken");
    expect(fixture(routines).health.paused()).toEqual([]);
  });
});

describe("automations paused for a fix in Needs you", () => {
  it("lists each once, under the failed-automation id, for people who may see its bot", async () => {
    const { pausedItems } = await import("./index.ts");
    const record = { routineId: "a", runId: "r", kind: "credit" as const, reason: "Its AI is out of credit", error: "", at: 5 };
    const routines = [{ id: "a", name: "Weekly cost report", enabled: false, botId: "b1" }];
    expect(pausedItems([record], routines, () => true)).toEqual([{ id: "fix:a", kind: "fix", automationId: "a", botId: "b1", title: "Weekly cost report is paused until it’s fixed", detail: "Its AI is out of credit", at: 5 }]);
    expect(pausedItems([record], routines, () => false)).toEqual([]);
  });
});
