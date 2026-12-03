import { describe, expect, it } from "vitest";

import type { InboxRow, InboxView } from "../../../shared/inbox.ts";
import type { RoutineRun } from "../../../shared/routines.ts";
import type { NeedsYouItem as UpstreamItem } from "../../../shared/today.ts";
import { partsLine } from "../../shared/needs-you.ts";
import { automationTrouble, lastingCause } from "./automations.ts";
import { buildNeedsYou } from "./build.ts";

const run = (status: RoutineRun["status"], at: number, error?: string): RoutineRun => ({
  id: `run-${at}`, routineId: "r1", routineName: "Daily report", target: "bot", botId: "b1", runOn: "maus", scheduledFor: at,
  status, manual: false, startedAt: at, finishedAt: at + 1, createdAt: at, ...(error ? { error } : {}),
} as RoutineRun);

const automation = { id: "r1", name: "Daily report", botId: "b1", enabled: true };

const askRow = (id: string, threadId: string, card: Partial<NonNullable<InboxRow["card"]>> = {}): InboxRow => ({
  id, kind: "ask", tab: "needs-you", from: { name: "WAF-AWS", botId: "b1" }, origin: { botId: "b1", threadId, title: "Chat" },
  text: "Which region?", at: 100, unread: true,
  card: { requestId: `req-${id}`, title: "Which region?", options: ["us-east-1", "eu-west-1"], ...card } as InboxRow["card"],
});

const view = (rows: InboxRow[]): InboxView => ({ botId: null, threadId: null, rows, anchor: null });

describe("automation trouble", () => {
  it("needs a fix at once when the model is not available, with the reason in plain words", () => {
    const item = automationTrouble(automation, [run("failed", 10, "Model 'gemini-3.8-flash' is not available for the current authentication mode.")]);
    expect(item).toMatchObject({ id: "fix:r1", kind: "fix", automationId: "r1", botId: "b1", title: "Daily report failed", detail: "The AI model it uses is not available" });
  });

  it("waits for a second failure in a row when another try may work", () => {
    expect(automationTrouble(automation, [run("failed", 10, "network reset")])).toBeNull();
    expect(automationTrouble(automation, [run("failed", 10, "network reset"), run("failed", 20, "network reset")])?.detail).toBe("It didn't finish the last 2 times");
  });

  it("clears after a success, or when the automation is off", () => {
    expect(automationTrouble(automation, [run("failed", 10, "unknown model x"), run("completed", 20)])).toBeNull();
    expect(automationTrouble({ ...automation, enabled: false }, [run("failed", 10, "unknown model x")])).toBeNull();
  });

  it("names lasting causes", () => {
    expect(lastingCause({ error: "401 Unauthorized" })).toMatch(/sign in/);
    expect(lastingCause({ error: "You have hit your usage limit" })).toMatch(/credit/);
    expect(lastingCause({ error: "socket hang up" })).toBeNull();
    expect(lastingCause({ error: 'Claude stopped with an error (HTTP 404; Claude says: "model: claude-nope-9").' })).toMatch(/model/);
    expect(lastingCause({ error: "Model 'gemini-3.8-flash' is not available for the current authentication mode." })).toMatch(/model/);
    expect(lastingCause({ error: "429 Too Many Requests: rate limit" })).toBeNull();
  });
});

describe("the one Needs you list", () => {
  const botName = (id: string) => ({ b1: "WAF-AWS", b2: "Infra DNS Bot" })[id];

  it("counts asks, approvals and fixes, and the parts add up to the total", () => {
    const report = buildNeedsYou({
      inbox: view([askRow("q1", "t1"), askRow("a1", "t2", { tool: "Bash" })]),
      upstream: [{ kind: "signed-out", id: "x", at: 5, instanceId: "claude", botIds: ["b2"] }],
      automations: [automationTrouble(automation, [run("failed", 10, "unknown model")])!],
      botName,
    });
    expect(report.items.map((item) => item.id)).toEqual(["answer:q1", "approval:a1", "fix:r1", "fix:signed-out:claude"]);
    expect(report.parts).toEqual({ answers: 1, approvals: 1, fixes: 2 });
    expect(report.total).toBe(4);
    expect(partsLine(report.parts)).toBe("1 answer · 1 approval · 2 fixes");
    expect(report.items[0]).toMatchObject({ title: "WAF-AWS is waiting for your answer", threadId: "t1", botId: "b1" });
    expect(report.items[1]!.title).toBe("WAF-AWS is waiting for your OK");
    expect(report.items[3]!.title).toBe("Infra DNS Bot can't work: an AI account is signed out");
  });

  it("lists a question once when both the inbox and upstream's Needs you have it", () => {
    const question: UpstreamItem = { kind: "question", id: "m1", at: 1, botId: "b1", threadId: "t1", text: "Which region?" };
    const elsewhere: UpstreamItem = { kind: "question", id: "m2", at: 2, botId: "b2", threadId: "t9", text: "Deploy now?" };
    const report = buildNeedsYou({ inbox: view([askRow("q1", "t1")]), upstream: [question, elsewhere], automations: [], botName });
    expect(report.items.map((item) => item.id)).toEqual(["answer:q1", "answer:t9"]);
    expect(report.total).toBe(2);
  });

  it("leaves settled lines and news out", () => {
    const news: InboxRow = { ...askRow("n1", "t3"), kind: "result", tab: "info" };
    const done: InboxRow = { ...askRow("d1", "t4"), tab: "done" };
    expect(buildNeedsYou({ inbox: view([news, done]), upstream: [], automations: [], botName }).total).toBe(0);
  });

  it("keeps one item per id when a feature adds one already listed", () => {
    const fix = automationTrouble(automation, [run("failed", 10, "unknown model")])!;
    expect(buildNeedsYou({ inbox: null, upstream: [], automations: [fix], extra: [{ ...fix, title: "Paused" }], botName }).total).toBe(1);
  });
});
