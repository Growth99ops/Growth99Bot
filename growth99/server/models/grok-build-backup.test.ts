import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { recoveryCapabilityError } from "../../../server/automatic-recovery.ts";
import { acpCapabilities } from "../../../server/drivers/acp/capabilities.ts";
import { GROK_BUILD_SUPPORT } from "../../../server/drivers/grok-build/driver.ts";
import { createLimitTakeover, type TakeoverEngine } from "../../../server/host/limit-takeover.ts";
import { localComputerAllowed } from "../../../server/local-routing.ts";
import type { ApprovalMode } from "../../../shared/approval-mode.ts";

const engine = (instanceId: string, driverKind: string, model: string, capabilities: TakeoverEngine["capabilities"]): TakeoverEngine => ({
  instanceId, driverKind, capabilities, snapshot: { state: "available", authenticated: true },
  models: { default: model, options: [{ id: model, label: model }] },
});
const grokCapabilities = acpCapabilities(GROK_BUILD_SUPPORT);
const everyTool = { ...grokCapabilities, localComputerMcp: true } as const;
const claude = engine("claude", "claudeAgent", "claude-opus-5-5", everyTool);
const grok = engine("grokBuild", "grokBuild", "auto", grokCapabilities);
const secondGrok = engine("grokBuild-2", "grokBuild", "auto", grokCapabilities);
const on = (one: TakeoverEngine) => ({ instanceId: one.instanceId, model: one.models.default! });

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function weigh(from: TakeoverEngine, to: TakeoverEngine, approval?: ApprovalMode) {
  const dir = mkdtempSync(join(tmpdir(), "g99-grok-backup-"));
  dirs.push(dir);
  return createLimitTakeover({
    file: join(dir, "notices.json"), holdsFile: join(dir, "holds.json"), engines: () => [claude, grok, secondGrok], configs: () => ({}), context: {},
    blockedUntil: () => null, chosen: () => [on(to)], engineName: (id) => id, tell: vi.fn(), record: vi.fn(),
  }).weighBackups("bot", on(from), "engine", approval);
}

describe("Grok Build as a backup AI", () => {
  it("takes over from an AI with every tool, at Ask, Auto and Full access", () => {
    expect(grokCapabilities.localComputerMcp).toBe("full-access");
    expect(recoveryCapabilityError(claude, grok)).toBeUndefined();
    for (const approval of ["ask", "auto", "full"] as const) expect(weigh(claude, grok, approval)).toEqual({ backups: [on(grok)], skipped: [] });
  });

  it("still gets this computer on a Full access turn only", () => {
    expect((["ask", "edits", "auto", "full"] as const).filter((mode) => localComputerAllowed(grokCapabilities.localComputerMcp, mode))).toEqual(["full"]);
  });

  it("is still refused without a tool the main AI has", () => {
    for (const key of ["browserMcp", "computerMcp", "agentsMcp", "images", "localComputerMcp"] as const) {
      expect(recoveryCapabilityError(claude, { ...grok, capabilities: { ...grokCapabilities, [key]: false } }), key).toMatch(/tools or attachments/);
    }
  });

  it("never carries another Grok Build sign-in's usage limit", () => {
    expect(weigh(grok, secondGrok)).toMatchObject({ backups: [], skipped: [{ why: "same-plan" }] });
  });
});
