import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { waitForExit } from "../../server/testing/cleanup.ts";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { launchVerificationServer, runControlOmb, verificationServerEnvironment, verificationServerArgs } from "../../scripts/control-omb.ts";
import type { WireBot, WireMessage } from "../../shared/wire.ts";

it.each(["direct", "copy", "retry", "unrelated"])("declines only the matching detached skill card (%s)", async mode => {
  const fixture = await launchVerificationServer();
  let child: ChildProcess | undefined;
  const { url } = fixture.info;
  const api = async <T>(path: string, body?: unknown) => {
    const response = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", origin: url },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    expect(response.ok, path + " " + JSON.stringify(data)).toBe(true);
    return data as T;
  };
  try {
    const { bot } = await api<{ bot: WireBot }>("/api/bots", { name: "Reporter", approvalMode: "ask" });
    const thread = "/api/threads/" + bot.threadId;
    const messages = async (): Promise<WireMessage[]> => (await api<{ messages: WireMessage[] }>(thread + "/messages?limit=50")).messages;
    const execution = mode === "direct" ? bot.threadId : (await api<{ task: { threadId: string } }>(
      "/api/bots/" + bot.id + "/tasks", { title: "Run", select: false },
    )).task.threadId;
    const requestId = "old-update";
    const card = {
      requestId, tool: "stage_skill", title: "Update skill", subtitle: "", options: ["Update", "Deny"],
      held: "no imported skill named weekly-report",
      skillRequest: { requestId, botId: bot.id, threadId: execution, action: "update", name: "weekly-report", stagedId: "gone" },
    };
    await waitForExit(fixture.child, { signal: "SIGTERM" });
    const db = new DatabaseSync(join(fixture.info.dataDir, "messages.db"));
    try {
      const insert = db.prepare("INSERT INTO messages(thread_id,id,at,role,kind,text,json) VALUES(?,?,1,'bot','options','',?)");
      const original = { id: "legacy", at: 1, role: "bot", kind: "options", card };
      insert.run(execution, original.id, JSON.stringify(mode === "retry"
        ? { ...original, card: { ...card, answered: "deny", dismissed: true, held: undefined } }
        : original));
      const copies = mode === "direct" ? [] : mode === "unrelated" ? ["copy", "unrelated"] : ["copy"];
      for (const id of copies) insert.run(bot.threadId, id, JSON.stringify({
        ...original, id, automation: { runId: "old-run", executionThreadId: execution, copyOf: id === "copy" ? original.id : "other", needsYou: true },
      }));
    } finally { db.close(); }
    const env = verificationServerEnvironment({}, fixture.info.dataDir, Number(new URL(url).port));
    child = spawn(process.execPath, verificationServerArgs(env), {
      cwd: fileURLToPath(new URL("../..", import.meta.url)), env, stdio: "ignore",
    });
    await expect.poll(async () => fetch(url + "/api/health").then(r => r.ok, () => false), { timeout: 20000 }).toBe(true);
    expect((await messages()).some(m => m.card?.requestId === requestId)).toBe(true);
    const deny = () => api<{ settlementPending?: boolean }>(thread + "/respond", { requestId, behavior: "deny" });
    const result = await deny();
    expect(result).toMatchObject({ ok: true, outcome: "rejected" });
    expect(result.settlementPending).toBeUndefined();
    expect(await deny()).toMatchObject({ alreadySettled: true, outcome: "rejected" });
    const rows = await messages();
    const displayed = rows.find(m => m.id === (mode === "direct" ? "legacy" : "copy"));
    expect(displayed?.card).toMatchObject({ answered: "deny", dismissed: true });
    expect(displayed?.automation?.needsYou).toBeUndefined();
    expect(displayed?.card?.held).toBeUndefined();
    if (mode === "unrelated") {
      const other = rows.find(m => m.id === "unrelated");
      expect(other?.automation?.needsYou).toBe(true);
      expect(other?.card?.answered).toBeUndefined();
      expect(other?.card?.dismissed).toBeFalsy();
      return;
    }
    const args = ["--bot", bot.id, "--task", bot.threadId, "--url", url];
    await runControlOmb(["send", ...args, "--text", "Continue without the skill."]);
    expect(await runControlOmb(["wait", ...args, "--timeout", "30"])).toMatchObject({ status: "settled" });
    expect((await messages()).some(m => m.text === "Continue without the skill.")).toBe(true);
  } finally {
    if (child) await waitForExit(child, { signal: "SIGTERM" });
    await fixture.close();
  }
}, 90_000);
