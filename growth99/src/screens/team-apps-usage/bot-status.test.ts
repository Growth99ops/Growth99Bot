import { describe, expect, it } from "vitest";

import type { EngineLimit } from "@/lib/limit-resets";
import type { Bot, Message } from "@/state/store";
import { startedAgo, statusOf } from "./bot-status";

const bot = (extra: Partial<Bot> = {}): Bot => ({
  id: "b", threadId: "t", name: "WAF-AWS", title: "", description: "", notifications: true, color: "blue", unread: false,
  modelSelection: { instanceId: "claude", model: "sonnet" }, messages: [], tasks: [{ threadId: "t", title: "TED scan", createdAt: 1 }],
  ...extra,
} as Bot);

const limit = (extra: Partial<EngineLimit>): EngineLimit => ({ engine: "claude", name: "Claude", usedPercent: 40, blocked: false, resetsAt: null, ...extra } as EngineLimit);

const failedStep = { id: "m1", role: "bot", kind: "activity", text: "", at: 1, tool: { name: "error: Unknown model gpt-9", ok: false } } as unknown as Message;

describe("statusOf", () => {
  it("is Ready with nothing going on", () => {
    expect(statusOf(bot())).toMatchObject({ kind: "ready", label: "Ready", sentence: "Ready" });
  });

  it("says what it works on, the step and how long ago it started", () => {
    const now = 10 * 60_000;
    const status = statusOf(bot({ busy: true, turnStartedAt: 3 * 60_000, tasks: [{ threadId: "t", title: "**TED scan**", createdAt: 1, busy: true, turnStartedAt: 3 * 60_000 }] }), { now });
    expect(status).toMatchObject({ kind: "working", label: "Working", sentence: "Working on TED scan — started 7 min ago" });
  });

  it("puts a question to the person before everything else", () => {
    const status = statusOf(bot({ busy: true, tasks: [{ threadId: "t", title: "Deploy", createdAt: 1, activity: "waiting-on-you" }] }));
    expect(status).toMatchObject({ kind: "waiting", label: "Waiting for you" });
    expect(status.sentence).toBe("Waiting for you — it asked about Deploy");
  });

  it("is Failed, never Ready, when its engine is out of usage", () => {
    expect(statusOf(bot(), { limits: [limit({ blocked: true })] })).toMatchObject({ kind: "failed", reason: "Usage limit reached" });
    expect(statusOf(bot(), { limits: [limit({ usedPercent: 100 })] }).kind).toBe("failed");
    expect(statusOf(bot(), { limits: [limit({ engine: "other", blocked: true })] }).kind).toBe("ready");
  });

  it("is Failed with the reason when the last step failed", () => {
    expect(statusOf(bot({ messages: [failedStep] }))).toMatchObject({ kind: "failed", reason: "Unknown model gpt-9", sentence: "Failed — Unknown model gpt-9" });
  });

  it("is Failed when the bot stopped responding", () => {
    expect(statusOf(bot({ activity: "dead" })).kind).toBe("failed");
  });

  it("is Paused while it waits for its computer", () => {
    expect(statusOf(bot({ activity: "parked.computer" })).kind).toBe("paused");
  });

  it("is Paused when a person paused it", () => {
    expect(statusOf(bot(), { paused: true })).toMatchObject({ kind: "paused", label: "Paused" });
    expect(statusOf(bot({ busy: true }), { paused: true }).kind).toBe("working");
  });

  it("always starts its sentence with its label", () => {
    for (const extra of [{}, { busy: true }, { activity: "dead" as const }, { activity: "parked.computer" as const }, { activity: "waiting-on-you" as const }]) {
      const status = statusOf(bot(extra));
      expect(status.sentence.startsWith(status.label)).toBe(true);
    }
  });
});

describe("startedAgo", () => {
  it("reads as plain words", () => {
    expect(startedAgo(0, 20_000)).toBe("just now");
    expect(startedAgo(0, 7 * 60_000)).toBe("7 min ago");
    expect(startedAgo(0, 125 * 60_000)).toBe("2 h ago");
  });
});
