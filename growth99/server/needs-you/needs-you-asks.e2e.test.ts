// A real server with the synthetic Claude CLI: a bot's question and approval show in Needs you as one answer and one
// approval, the same count upstream's inbox gives, and each one answered leaves the list at once.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { launchCloudSendFixture, type CloudSendFixture } from "../../../scripts/testing/cloud-send-fixture.ts";
import { hostTimeout } from "../../../server/testing/host-timeout.ts";
import { NEEDS_YOU_PATH, type NeedsYouReport } from "../../shared/needs-you.ts";

const ENGINE = `const dir = process.env.FAKE_CLAUDE_FIXTURE_DIR;
process.env.FAKE_CLAUDE_ROOM_PLAN = dir + "/room-plan.json";`;

let fx: CloudSendFixture;

async function until(done: () => Promise<boolean>, what: string, timeoutMs = hostTimeout(60_000)): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!(await done())) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

const needsYou = async () => (await fx.local("GET", NEEDS_YOU_PATH)).body as NeedsYouReport;
const inboxCount = async () => (await fx.local("GET", "/api/inbox/count")).body.count as number;

beforeAll(async () => {
  fx = await launchCloudSendFixture({ onePasswordToken: "ops_fake-needs-you-0000", desktopEngine: ENGINE });
  writeFileSync(join(fx.root, "desktop", "room-plan.json"), "{}");
}, hostTimeout(180_000));

afterAll(async () => { await fx?.close(); });

describe.skipIf(process.platform === "win32")("Growth99 Needs you, asks", () => {
  it("lists a question and an approval once each, agrees with the inbox, and drops each one answered", async () => {
    const created = await fx.local("POST", "/api/bots", { name: "Eli", modelSelection: { instanceId: "claude", model: "claude-sonnet-5" } });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const eli = created.body.bot as { id: string };
    expect((await fx.local("PATCH", `/api/bots/${eli.id}`, { approvalMode: "ask", applyToAllThreads: true })).status).toBe(200);
    const thread = async (title: string) => (await fx.local("POST", `/api/bots/${eli.id}/tasks`, { title })).body.task.threadId as string;
    const pricing = await thread("Pricing work");
    const launch = await thread("Launch work");
    writeFileSync(join(fx.root, "desktop", "room-plan.json"), JSON.stringify({ [eli.id]: { script: [
      { key: "P1", match: ["P1-GO"], timeoutMs: 120_000, approve: { tool: "Bash", input: { command: "echo hi" } }, reply: "P1: done", replyIfDenied: "P1: denied" },
      { key: "Q1", match: ["Q1-GO"], timeoutMs: 120_000, steps: [{ server: "ogb", tool: "ask_user", arguments: { question: "Which page?", choices: ["Home", "Pricing"] }, capture: { answer: "([\\s\\S]+)" } }], reply: "Q1: going with {{answer}}" },
    ] } }));
    expect((await fx.local("POST", `/api/bots/${eli.id}/messages`, { text: "P1-GO", threadId: pricing })).status).toBe(202);
    expect((await fx.local("POST", `/api/bots/${eli.id}/messages`, { text: "Q1-GO", threadId: launch })).status).toBe(202);

    await until(async () => (await needsYou()).total - (await needsYou()).parts.fixes === 2, "the question and the approval in Needs you");
    const report = await needsYou();
    expect(report.parts).toMatchObject({ answers: 1, approvals: 1 });
    expect(report.parts.answers + report.parts.approvals).toBe(await inboxCount());
    const question = report.items.find((item) => item.kind === "answer")!;
    const approval = report.items.find((item) => item.kind === "approval")!;
    expect(question).toMatchObject({ threadId: launch, botId: eli.id, title: "Eli is waiting for your answer" });
    expect(approval).toMatchObject({ threadId: pricing, botId: eli.id, title: "Eli is waiting for your OK" });

    const rows = (await fx.local("GET", "/api/inbox")).body.rows as Array<{ id: string; card?: { requestId?: string } }>;
    const questionRow = rows.find((row) => `answer:${row.id}` === question.id)!;
    expect((await fx.local("POST", `/api/threads/${launch}/respond`, { requestId: questionRow.card!.requestId, behavior: "answer", message: "Pricing" })).status).toBe(200);
    await until(async () => !(await needsYou()).items.some((item) => item.id === question.id), "the answered question to leave Needs you");
    const after = await needsYou();
    expect(after.parts).toMatchObject({ answers: 0, approvals: 1 });
    expect(after.parts.answers + after.parts.approvals).toBe(await inboxCount());
  }, hostTimeout(180_000));
});
