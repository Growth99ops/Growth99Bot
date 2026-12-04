import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { ModelSelection } from "../../../shared/wire.ts";
import { routineThreadModel } from "../../../server/routine-input.ts";
import { RoutineManager } from "../../../server/routines.ts";
import type { AuditRow } from "../department-access/service.ts";
import { modelGone, type CatalogEngine } from "../models/offered.ts";
import { createAutomationModels, routinesFollowingBot, routinesOnGoneModels, threadsFollowingBot, type AutomationBot, type AutomationRoutines, type Selection } from "./follow-bot-model.ts";

const GONE_FLASH = { instanceId: "antigravity-1", model: "gemini-3.8-flash" };
const FLASH = { instanceId: "antigravity-1", model: "gemini-3-flash" };
const PRO = { instanceId: "antigravity-1", model: "gemini-3-pro" };
const SONNET = { instanceId: "claude", model: "claude-sonnet-5" };
const REMOVED = { instanceId: "antigravity-2", model: "gemini-3-flash" };

const engines = new Map<string, CatalogEngine>([
  ["antigravity-1", { driverKind: "antigravityAgent", models: { default: "gemini-3-pro", options: [{ id: "gemini-3-pro" }, { id: "gemini-3-flash", variants: [{ id: "low", label: "Low" }, { id: "high", label: "High" }] }] } }],
  ["claude", { driverKind: "claudeAgent", models: { default: "claude-sonnet-5", options: [{ id: "claude-sonnet-5" }] } }],
]);
const engine = (id: string) => engines.get(id);

describe("modelGone", () => {
  it("names gemini-3.8-flash gone once Antigravity no longer offers it, and a removed account's model", () => {
    expect(modelGone(GONE_FLASH, engine)).toBe("model-not-offered");
    expect(modelGone(REMOVED, engine)).toBe("account-removed");
  });

  it("keeps a model the engine offers, including one at its usage limit, and Antigravity's ids with a thinking level", () => {
    expect(modelGone(FLASH, engine)).toBeNull();
    expect(modelGone(PRO, engine)).toBeNull();
    expect(modelGone({ instanceId: "antigravity-1", model: "gemini-3-flash-high" }, engine)).toBeNull();
  });

  it("never judges an unlisted id on an engine that runs any id, or on a list the engine has not confirmed", () => {
    expect(modelGone({ instanceId: "claude", model: "claude-sonnet-5-20261101" }, engine)).toBeNull();
    const unconfirmed = (id: string) => id === "antigravity-1" ? { ...engines.get(id)!, modelsUnconfirmed: true } : engine(id);
    expect(modelGone(GONE_FLASH, unconfirmed)).toBeNull();
  });
});

describe("which automations follow the bot", () => {
  const routines = [
    { id: "r-following", name: "Inbox sweep", botId: "bot-1", modelSelection: { ...GONE_FLASH, variant: "high" } },
    { id: "r-own", name: "Weekly report", botId: "bot-1", modelSelection: SONNET },
    { id: "r-bot", name: "Daily digest", botId: "bot-1" },
    { id: "r-other-bot", name: "Other", botId: "bot-2", modelSelection: GONE_FLASH },
  ];

  it("moves the bot's routines that were on its previous model, and keeps one set deliberately to another model", () => {
    expect(routinesFollowingBot(routines, "bot-1", GONE_FLASH).map((routine) => routine.id)).toEqual(["r-following"]);
  });

  it("finds routines whose model can't run, and keeps a deliberately different model that still runs", () => {
    const gone = [...routines, { id: "r-removed", name: "Removed", botId: "bot-1", modelSelection: REMOVED }, { id: "r-limited", name: "Limited", botId: "bot-1", modelSelection: FLASH }];
    expect(routinesOnGoneModels(gone, engine).map(({ routine, why }) => [routine.id, why])).toEqual([
      ["r-following", "model-not-offered"], ["r-other-bot", "model-not-offered"], ["r-removed", "account-removed"],
    ]);
    expect(routinesOnGoneModels(gone, engine, "bot-2").map(({ routine }) => routine.id)).toEqual(["r-other-bot"]);
  });

  it("unpins only automation threads that were on the bot's previous model", () => {
    const bot: AutomationBot = { id: "bot-1", name: "Ops", modelSelection: PRO, tasks: [
      { threadId: "run", routineRunId: "run-1", modelSelection: GONE_FLASH },
      { threadId: "run-own", routineRunId: "run-2", modelSelection: SONNET },
      { threadId: "chat", modelSelection: GONE_FLASH },
    ] };
    expect(threadsFollowingBot(bot, GONE_FLASH)).toEqual(["run"]);
  });
});

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture(botModel: Selection) {
  const dir = mkdtempSync(join(tmpdir(), "g99-automation-model-"));
  dirs.push(dir);
  const manager = new RoutineManager({ file: join(dir, "routines.json"), now: () => Date.now(), botState: () => "ready", createTask: () => ({ threadId: "thread-1" }), startTurn: async () => {} });
  const listeners = new Set<(change: { type: string; botId?: string }) => void>();
  const bot: AutomationBot & { tasks: Array<{ threadId: string; routineRunId?: string; modelSelection?: Selection }> } = { id: "bot-1", name: "Ops", modelSelection: botModel, tasks: [] };
  const notices: string[] = [];
  const rows: AuditRow[] = [];
  const logs: string[] = [];
  const runs = new Map<string, string>();
  const routines: AutomationRoutines = {
    listRoutines: () => manager.listRoutines(),
    update: (id, patch) => manager.update(id, patch),
    runForThread: (threadId) => runs.has(threadId) ? { routineId: runs.get(threadId)! } : null,
  };
  const emit = () => { for (const listener of listeners) listener({ type: "bot", botId: bot.id }); };
  const models = createAutomationModels({
    store: {
      bots: [bot],
      bot: (id) => id === bot.id ? bot : null,
      taskByThread: (_botId, threadId) => bot.tasks.find((task) => task.threadId === threadId),
      appendMessage: (_threadId, message) => void notices.push(message.tool.name),
      onChange: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    },
    routines: () => routines,
    engine,
    follow: (_botId, threadIds) => {
      const moved = bot.tasks.filter((task) => threadIds.includes(task.threadId) && task.modelSelection);
      for (const task of moved) delete task.modelSelection;
      if (moved.length) emit();
      return moved.map((task) => task.threadId);
    },
    name: (selection) => selection.model,
    log: (line) => void logs.push(line),
    record: (row) => void rows.push(row),
    healEveryMs: 3_600_000,
  });
  const daily = { type: "daily" as const, time: "09:00", weekdays: [1] };
  const routine = (name: string, modelSelection?: Selection) => manager.create({ name, prompt: "Do the work", botId: bot.id, schedule: daily, ...(modelSelection ? { modelSelection: modelSelection as ModelSelection } : {}) });
  const own = (id: string) => manager.listRoutines().find((candidate) => candidate.id === id)?.modelSelection;
  const runsOn = (id: string) => routineThreadModel(manager.listRoutines().find((candidate) => candidate.id === id), { bot: () => undefined, engineSwitchNeedsAsk: () => false });
  const moveBot = (selection: Selection) => { bot.modelSelection = selection; emit(); };
  return { manager, bot, models, routine, own, runsOn, moveBot, runs, notices, rows, logs };
}

describe("automation models on upstream's routines", () => {
  it("on start, moves a routine on gemini-3.8-flash and one on a removed account to the bot's model, and records it", () => {
    const f = fixture(PRO);
    const gone = f.routine("Inbox sweep", GONE_FLASH);
    const removed = f.routine("Removed account", REMOVED);
    const kept = f.routine("Weekly report", SONNET);
    const limited = f.routine("Busy model", FLASH);
    f.models.start();
    expect(f.runsOn(gone.id)).toBeUndefined();
    expect(f.runsOn(removed.id)).toBeUndefined();
    expect(f.own(kept.id)).toEqual(SONNET);
    expect(f.own(limited.id)).toEqual(FLASH);
    expect(f.rows.map((row) => [row.action, row.target?.name, row.before?.model, row.after?.reason]).sort()).toEqual([
      ["automation.model.follow", "Inbox sweep", "gemini-3.8-flash", "its engine no longer offers it"],
      ["automation.model.follow", "Removed account", "gemini-3-flash", "its account was removed"],
    ]);
    expect(f.logs.some((line) => line.includes("now follows its bot's model (gemini-3-pro) instead of gemini-3.8-flash"))).toBe(true);
    f.models.close();
  });

  it("when the bot's model changes, moves routines that were on its old model and keeps one deliberately on another", () => {
    const f = fixture(FLASH);
    const following = f.routine("Inbox sweep", FLASH);
    const deliberate = f.routine("Weekly report", SONNET);
    const plain = f.routine("Daily digest");
    f.bot.tasks.push({ threadId: "same-conversation", routineRunId: "run-1", modelSelection: FLASH }, { threadId: "chat", modelSelection: FLASH });
    f.models.start();
    expect(f.rows).toEqual([]);
    f.moveBot(PRO);
    expect(f.own(following.id)).toBeUndefined();
    expect(f.own(deliberate.id)).toEqual(SONNET);
    expect(f.own(plain.id)).toBeUndefined();
    expect(f.bot.tasks.map((task) => [task.threadId, task.modelSelection?.model])).toEqual([["same-conversation", undefined], ["chat", "gemini-3-flash"]]);
    expect(f.rows.map((row) => row.after?.reason)).toEqual(["it was the bot's model, and the bot moved"]);
    f.moveBot(PRO);
    expect(f.rows).toHaveLength(1);
    f.models.close();
  });

  it("before a run's turn, runs on the bot's model when the routine's model is gone, and leaves a limited model alone", () => {
    const f = fixture(PRO);
    const gone = f.routine("Inbox sweep", GONE_FLASH);
    const limited = f.routine("Busy model", FLASH);
    f.bot.tasks.push({ threadId: "run-gone", routineRunId: "run-1", modelSelection: GONE_FLASH }, { threadId: "run-limited", routineRunId: "run-2", modelSelection: FLASH });
    f.runs.set("run-gone", gone.id);
    f.runs.set("run-limited", limited.id);
    f.models.turn(f.bot.id, "run-gone");
    f.models.turn(f.bot.id, "run-limited");
    expect(f.own(gone.id)).toBeUndefined();
    expect(f.own(limited.id)).toEqual(FLASH);
    expect(f.bot.tasks.map((task) => task.modelSelection?.model)).toEqual([undefined, "gemini-3-flash"]);
    expect(f.notices).toEqual(["notice: This automation's model (gemini-3.8-flash) can't run (its engine no longer offers it), so it now uses Ops's model (gemini-3-pro)."]);
  });

  it("heals a webhook run's thread, which has no routine of its own, and keeps a bot with a Custom grant where it is", () => {
    const f = fixture(PRO);
    f.bot.tasks.push({ threadId: "webhook-run", routineRunId: "run-1", modelSelection: REMOVED });
    f.runs.set("webhook-run", "webhook-1");
    f.bot.approvalGrant = { kind: "custom" };
    f.models.turn(f.bot.id, "webhook-run");
    expect(f.bot.tasks[0]!.modelSelection).toEqual(REMOVED);
    delete f.bot.approvalGrant;
    f.models.turn(f.bot.id, "webhook-run");
    expect(f.bot.tasks[0]!.modelSelection).toBeUndefined();
    expect(f.notices[0]).toContain("its account was removed");
  });
});
