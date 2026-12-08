// A real server with the fake engine and a stand-in OAuth provider: a bot adds a shared MCP server and shows its Sign in
// card; a member signs in from it and the bot carries on, while a viewer and a pairing-code session stay refused.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { verificationServerArgs, verificationServerEnvironment } from "../../../scripts/control-omb.ts";
import { SessionRegistry } from "../../../server/sessions.ts";
import { removeTempDir, waitForExit } from "../../../server/testing/cleanup.ts";
import { startFakePostiz, type FakePostiz } from "../../../server/testing/fake-postiz.ts";
import { freePortBlock } from "../../../server/testing/ports.ts";
import { VIEW_ONLY_ERROR } from "../department-access/viewer-gate.ts";
import { COMMAND_TEST_ADMINS_ONLY } from "./mcp-panel-gate.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FAKE_CLI = join(ROOT, "server", "testing", "fake-claude-cli.ts");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";
const VIC = "vic@example.test";
const PHONE = "phone";

let child: ChildProcess | undefined;
let provider: FakePostiz | undefined;
let dataDir = "";
let gate = "";
let base = "";
const tokens: Record<string, string> = {};

const api = async (method: string, path: string, body?: unknown, as = BOSS, token?: string): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${token ?? tokens[as]}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const dump = (): any => {
  try { return JSON.parse(readFileSync(join(dataDir, "fake-claude-dump.json"), "utf8")); } catch { return null; }
};

const posixOnly = describe.skipIf(process.platform === "win32" && !process.env.G99_E2E_FORCE);

posixOnly("Growth99 members sign in from a shared MCP server's card, end to end", () => {
  beforeAll(async () => {
    provider = await startFakePostiz();
    dataDir = mkdtempSync(join(tmpdir(), "g99-mcp-card-"));
    mkdirSync(join(dataDir, "tmp"), { recursive: true });
    gate = join(dataDir, "finish-turn");
    writeFileSync(join(dataDir, "config.json"), JSON.stringify({
      features: { smartSetupChoices: false },
      signIn: { admins: [BOSS], members: [ANA, VIC] },
      instances: { claude: { driver: "claudeAgent", displayName: "Fixture", config: { cli: FAKE_CLI } } },
    }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA, VIC]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    tokens[PHONE] = registry.issue({ label: "Paired phone", scopes: ["client"] }).token;
    registry.close();
    const port = await freePortBlock([0, 1]);
    base = `http://127.0.0.1:${port}`;
    const env = verificationServerEnvironment({ ...process.env, FAKE_CLAUDE_MODE: "slow", FAKE_CLAUDE_SLOW_FINISH_GATE: gate }, dataDir, port);
    let log = "";
    child = spawn(process.execPath, verificationServerArgs(env), { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout!.on("data", (chunk) => (log += chunk));
    child.stderr!.on("data", (chunk) => (log += chunk));
    const deadline = Date.now() + 40_000;
    for (;;) {
      try {
        if ((await fetch(`${base}/api/health`)).ok) break;
      } catch {
        // not up yet
      }
      if (Date.now() > deadline) throw new Error(`server never came up:\n${log}`);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }, 60_000);

  afterAll(async () => {
    if (child) await waitForExit(child, { signal: "SIGTERM" });
    await provider?.close();
    if (dataDir) await removeTempDir(dataDir);
  });

  it("lets a member sign in from the card, and keeps viewers and pairing-code sessions out", async () => {
    expect((await api("PUT", "/api/growth99/department-access/viewers", { email: VIC, scope: "global" })).status).toBe(200);
    const bot = (await api("POST", "/api/bots", { name: "Iris" })).body.bot;
    expect((await api("POST", `/api/bots/${bot.id}/messages`, { threadId: bot.threadId, text: "Connect Postiz", sendId: "g99-mcp-card-send-0001" }, ANA)).status).toBe(202);
    let first: any;
    await expect.poll(() => { first = dump(); return JSON.stringify(first?.prompt ?? "").includes("Connect Postiz"); }, { timeout: 20_000 }).toBe(true);
    const turn: string = first.mcpConfig.mcpServers.agents.env.OMB_COMMS_TOKEN;
    expect((await api("POST", "/api/internal/mcp-servers", { action: "add", name: "postiz", type: "http", url: `${provider!.url}/mcp-oauth-dynamic` }, BOSS, turn)).status).toBe(201);
    expect((await api("POST", "/api/internal/mcp-servers", { action: "sign_in", name: "postiz" }, BOSS, turn)).status).toBe(202);
    let card: any;
    await expect.poll(async () => {
      card = (await api("GET", `/api/threads/${bot.threadId}/messages`, undefined, ANA)).body.messages.find((message: any) => message.kind === "connector");
      return card?.connector.source;
    }, { timeout: 20_000 }).toBe("mcp");
    writeFileSync(gate, "");
    await expect.poll(async () => (await api("GET", "/api/bots?messages=0")).body.bots.find((each: any) => each.id === bot.id)?.busy, { timeout: 20_000 }).toBe(false);

    const authorize = `/api/bots/${bot.id}/connector-cards/${card.id}/authorize`;
    expect(await api("POST", authorize, { threadId: bot.threadId }, VIC)).toEqual({ status: 403, body: { error: VIEW_ONLY_ERROR } });
    expect(await api("POST", authorize, { threadId: bot.threadId }, PHONE)).toEqual({ status: 409, body: { error: "Only an admin of this installation can sign in to Postiz." } });
    expect(provider!.counts.register).toBe(0);

    const started = await api("POST", authorize, { threadId: bot.threadId }, ANA);
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    expect(await (await fetch(started.body.url)).text()).toMatch(/^Signed in\./);
    await expect.poll(() => JSON.stringify(dump()?.prompt ?? "").includes("the person signed in to postiz"), { timeout: 20_000 }).toBe(true);
  }, 90_000);

  it("lets a member sign in to and test a server from Apps → MCP servers, and keeps changing it and everyone else admins'", async () => {
    const added = await api("POST", "/api/mcp/servers", { name: "planner", type: "http", url: `${provider!.url}/mcp-oauth-dynamic` });
    expect(added.status, JSON.stringify(added.body)).toBeLessThan(300);
    const start = "/api/mcp/servers/planner/sign-in";
    expect(await api("POST", start, undefined, PHONE)).toMatchObject({ status: 403, body: { error: "forbidden: this session lacks the admin scope" } });
    expect(await api("POST", start, undefined, VIC)).toEqual({ status: 403, body: { error: VIEW_ONLY_ERROR } });

    const started = await api("POST", start, undefined, ANA);
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    expect(started.body.auth.phase).toBe("waiting");
    expect(await (await fetch(started.body.auth.authorizationUrl)).text()).toMatch(/^Signed in\./);
    await expect.poll(async () => (await api("GET", `${start}/${started.body.auth.flowId}`, undefined, ANA)).body.auth?.phase, { timeout: 20_000 }).toBe("succeeded");

    const tested = await api("POST", "/api/mcp/servers/planner/test", undefined, ANA);
    expect(tested.status, JSON.stringify(tested.body)).toBe(200);
    expect(tested.body.ok).toBe(true);
    expect((await api("POST", "/api/mcp/servers/planner/test", undefined, PHONE)).status).toBe(403);
    expect((await api("POST", "/api/mcp/servers/planner/sign-out", undefined, ANA)).status).toBe(403);
    expect((await api("PATCH", "/api/mcp/servers/planner", { enabled: false }, ANA)).status).toBe(403);

    expect((await api("POST", "/api/mcp/servers", { name: "local", command: process.execPath, args: ["-e", ""] })).status).toBeLessThan(300);
    expect(await api("POST", "/api/mcp/servers/local/test", undefined, ANA)).toEqual({ status: 403, body: { error: COMMAND_TEST_ADMINS_ONLY } });
  }, 60_000);
});
