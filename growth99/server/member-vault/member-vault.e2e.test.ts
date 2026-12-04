// A real server with the fake engine, an admin, two members, a viewer and a pairing-code session: each member keeps their
// own Vault entries, nobody else lists, changes or uses them, and a member's own secret card keeps what they type as theirs.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { verificationServerArgs, verificationServerEnvironment } from "../../../scripts/control-omb.ts";
import { SessionRegistry } from "../../../server/sessions.ts";
import { removeTempDir, waitForExit } from "../../../server/testing/cleanup.ts";
import { freePortBlock } from "../../../server/testing/ports.ts";
import { VIEW_ONLY_ERROR } from "../department-access/viewer-gate.ts";
import { ADMIN_REASON } from "./routes.ts";
import { NO_ADDRESS_REASON } from "./person.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FAKE_CLI = join(ROOT, "server", "testing", "fake-claude-cli.ts");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";
const RAJ = "raj@example.test";
const VIC = "vic@example.test";
const PHONE = "phone";
const MINE = "/api/growth99/my-vault";

let child: ChildProcess | undefined;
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
const names = (secrets: Array<{ name: string }>) => secrets.map((secret) => secret.name).sort();
const dump = (): any => JSON.parse(readFileSync(join(dataDir, "fake-claude-dump.json"), "utf8"));
const turnToken = (): string => dump().mcpConfig.mcpServers.agents.env.OMB_COMMS_TOKEN;

async function idle(botId: string): Promise<void> {
  await expect.poll(async () => (await api("GET", "/api/bots?messages=0")).body.bots.find((bot: { id: string }) => bot.id === botId)?.busy,
    { timeout: 20_000 }).toBe(false);
}

async function freshTurn(previousPid: number | undefined): Promise<string> {
  await expect.poll(() => {
    try { return dump().pid !== previousPid && Boolean(turnToken()); } catch { return false; }
  }, { timeout: 20_000 }).toBe(true);
  return turnToken();
}

const posixOnly = describe.skipIf(process.platform === "win32" && !process.env.G99_E2E_FORCE);

posixOnly("Growth99 members' own Vault entries, end to end", () => {
  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), "g99-member-vault-"));
    mkdirSync(join(dataDir, "tmp"), { recursive: true });
    gate = join(dataDir, "finish-turn");
    writeFileSync(join(dataDir, "config.json"), JSON.stringify({
      features: { smartSetupChoices: false },
      signIn: { admins: [BOSS], members: [ANA, RAJ, VIC] },
      instances: { claude: { driver: "claudeAgent", displayName: "Fixture", config: { cli: FAKE_CLI } } },
    }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA, RAJ, VIC]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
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
    if (dataDir) await removeTempDir(dataDir);
  });

  let anaSecret = "";
  let teamSecret = "";

  it("lets a member add, change and list their own secrets, and nobody else's", async () => {
    const added = await api("POST", `${MINE}/secrets`, { name: "DEPLOY_TOKEN", value: "ana-canary-1", bots: "all" }, ANA);
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(JSON.stringify(added.body)).not.toContain("ana-canary");
    anaSecret = added.body.secret.id;
    const changed = await api("PATCH", `${MINE}/secrets/${anaSecret}`, { value: "ana-canary-2" }, ANA);
    expect(changed.status).toBe(200);
    expect(JSON.stringify(changed.body)).not.toContain("ana-canary");
    const team = await api("POST", "/api/vault/secrets", { name: "TEAM_ONLY", value: "team-canary", bots: "all" }, BOSS);
    expect(team.status).toBe(201);
    teamSecret = team.body.secret.id;

    const own = await api("GET", MINE, undefined, ANA);
    expect(own.body).toMatchObject({ available: true });
    expect(names(own.body.secrets)).toEqual(["DEPLOY_TOKEN"]);
    expect(names((await api("GET", "/api/vault", undefined, ANA)).body.secrets)).toEqual(["DEPLOY_TOKEN"]);
    expect(JSON.stringify(own.body)).not.toContain("canary");

    expect((await api("GET", MINE, undefined, RAJ)).body.secrets).toEqual([]);
    expect((await api("GET", "/api/vault", undefined, RAJ)).body.secrets).toEqual([]);
    expect(names((await api("GET", "/api/vault", undefined, BOSS)).body.secrets)).toEqual(["TEAM_ONLY"]);
  });

  it("refuses another member's and the server's entries as missing", async () => {
    expect((await api("PATCH", `${MINE}/secrets/${anaSecret}`, { value: "raj-overwrite" }, RAJ)).status).toBe(404);
    expect((await api("DELETE", `${MINE}/secrets/${anaSecret}`, undefined, RAJ)).status).toBe(404);
    expect((await api("DELETE", `/api/vault/secrets/${anaSecret}`, undefined, RAJ)).status).toBe(404);
    expect((await api("PATCH", `${MINE}/secrets/${teamSecret}`, { value: "ana-overwrite" }, ANA)).status).toBe(404);
    expect((await api("DELETE", `${MINE}/secrets/${teamSecret}`, undefined, ANA)).status).toBe(404);
    expect((await api("DELETE", `/api/vault/secrets/${teamSecret}`, undefined, ANA)).status).toBe(404);
    expect((await api("POST", "/api/vault/secrets", { name: "SNEAKY", value: "x", bots: "all" }, ANA)).status).toBe(403);
    expect((await api("POST", `${MINE}/secrets`, { name: "ELSEWHERE", value: "x", bots: ["no-such-bot"] }, ANA)).status).toBe(400);
    const hidden = (await api("POST", "/api/bots", { name: "Opsbot", section: "Ops" })).body.bot;
    const role = await api("POST", "/api/growth99/department-access/roles", { name: "Ops", members: [RAJ] });
    expect((await api("PUT", "/api/growth99/department-access/departments", { department: "Ops", roles: [role.body.value.id] })).status).toBe(200);
    expect((await api("POST", `${MINE}/secrets`, { name: "ELSEWHERE", value: "x", bots: [hidden.id] }, ANA)).status).toBe(400);
    expect((await api("POST", `${MINE}/secrets`, { name: "OPS_KEY", value: "raj-ops", bots: [hidden.id] }, RAJ)).status).toBe(201);
    expect((await api("DELETE", `${MINE}/secrets/${(await api("GET", MINE, undefined, RAJ)).body.secrets[0].id}`, undefined, RAJ)).status).toBe(200);
    expect(names((await api("GET", MINE, undefined, ANA)).body.secrets)).toEqual(["DEPLOY_TOKEN"]);
    expect(names((await api("GET", "/api/vault", undefined, BOSS)).body.secrets)).toEqual(["TEAM_ONLY"]);
  });

  it("keeps viewers, pairing codes and admins out of members' own entries", async () => {
    expect((await api("PUT", "/api/growth99/department-access/viewers", { email: VIC, scope: "global" })).status).toBe(200);
    const viewer = await api("POST", `${MINE}/secrets`, { name: "VIEWER", value: "x" }, VIC);
    expect(viewer).toMatchObject({ status: 403, body: { error: VIEW_ONLY_ERROR } });
    expect((await api("DELETE", `${MINE}/secrets/${anaSecret}`, undefined, VIC)).status).toBe(403);
    expect((await api("GET", MINE, undefined, PHONE)).body).toEqual({ available: false, reason: NO_ADDRESS_REASON, secrets: [] });
    expect((await api("POST", `${MINE}/secrets`, { name: "PHONE", value: "x" }, PHONE))).toMatchObject({ status: 403, body: { error: NO_ADDRESS_REASON } });
    expect((await api("GET", MINE, undefined, BOSS)).body).toMatchObject({ available: false, reason: ADMIN_REASON });
    expect((await api("POST", `${MINE}/secrets`, { name: "BOSS", value: "x" }, BOSS)).status).toBe(403);
  });

  it("lets a member's own turn use their secret, and keeps another member's card answer as that member's own", async () => {
    const bot = (await api("POST", "/api/bots", { name: "Vaulted" })).body.bot;
    expect(bot?.id).toBeTruthy();
    const ask = (token: string) => api("POST", "/api/internal/request-credential", {
      fromBotId: bot.id, fromThreadId: bot.threadId, label: "DEPLOY_TOKEN", reason: "Deploys the site", delivery: "file",
    }, undefined, token);

    expect((await api("POST", `/api/bots/${bot.id}/messages`, { text: "Deploy the site", threadId: bot.threadId }, ANA)).status).toBeLessThan(300);
    const anaToken = await freshTurn(undefined);
    expect(JSON.stringify(dump())).toContain("DEPLOY_TOKEN");
    const handed = await ask(anaToken);
    expect(handed.status, JSON.stringify(handed.body)).toBe(200);
    expect(handed.body.text).toContain("to the file");
    expect(JSON.stringify(handed.body)).not.toContain("canary");
    const anaPid = dump().pid;
    writeFileSync(gate, "finish");
    await idle(bot.id);

    unlinkSync(gate);
    expect((await api("POST", `/api/bots/${bot.id}/messages`, { text: "Deploy it for me too", threadId: bot.threadId }, RAJ)).status).toBeLessThan(300);
    const rajToken = await freshTurn(anaPid);
    expect(JSON.stringify(dump())).not.toContain("DEPLOY_TOKEN");
    const card = await ask(rajToken);
    expect(card.status, JSON.stringify(card.body)).toBe(201);
    const save = (as: string, value: string) => api("POST", `/api/bots/${bot.id}/secret-cards/${card.body.messageId}/save`, { threadId: bot.threadId, value }, as);
    expect((await save(ANA, "ana-into-raj")).status).toBe(403);
    expect((await save(VIC, "vic-into-raj")).status).toBe(403);
    const saved = await save(RAJ, "raj-canary");
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(JSON.stringify(saved.body)).not.toContain("canary");
    writeFileSync(gate, "finish");
    await idle(bot.id);

    const raj = (await api("GET", MINE, undefined, RAJ)).body.secrets;
    expect(raj).toEqual([expect.objectContaining({ name: "DEPLOY_TOKEN", source: "card", bots: [bot.id] })]);
    expect((await api("GET", MINE, undefined, ANA)).body.secrets.map((secret: { id: string }) => secret.id)).toEqual([anaSecret]);
    expect(names((await api("GET", "/api/vault", undefined, BOSS)).body.secrets)).toEqual(["TEAM_ONLY"]);
  }, 90_000);
});
