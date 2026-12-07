// A real server with an admin and a member: a member who adds a Claude, ChatGPT or Antigravity account gets back the
// read-only copy of the account list that GET /api/instances gives them, and still signs in only the accounts added.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { verificationServerArgs, verificationServerEnvironment } from "../../../scripts/control-omb.ts";
import { SessionRegistry } from "../../../server/sessions.ts";
import { removeTempDir, waitForExit } from "../../../server/testing/cleanup.ts";
import { freePortBlock } from "../../../server/testing/ports.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FAKE_CLI = join(ROOT, "server", "testing", "fake-claude-cli.ts");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";
const ADDRESS = "owner-account@example.test";

let child: ChildProcess | undefined;
let dataDir = "";
let base = "";
const tokens: Record<string, string> = {};

const api = async (method: string, path: string, body?: unknown, as = BOSS): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${tokens[as]}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const ADMIN_ONLY_FIELDS = ["install", "cliDefault", "cliCandidates", "freeUpSpace", "modelsUnconfirmed"];

function expectMemberCopy(instances: Array<Record<string, any>>): void {
  expect(instances.length).toBeGreaterThan(0);
  const text = JSON.stringify(instances);
  expect(text).not.toContain(ADDRESS);
  expect(text).not.toContain(FAKE_CLI.replaceAll("\\", "\\\\"));
  for (const instance of instances) {
    expect(instance.readOnly, instance.instanceId).toBe(true);
    for (const field of ADMIN_ONLY_FIELDS) expect(instance, `${instance.instanceId}.${field}`).not.toHaveProperty(field);
    expect(Object.keys(instance.snapshot).sort().filter((key) => key !== "authenticated")).toEqual(["state"]);
    if (instance.authentication) expect(Object.keys(instance.authentication)).toEqual(["method"]);
  }
}

const posixOnly = describe.skipIf(process.platform === "win32" && !process.env.G99_E2E_FORCE);

posixOnly("Growth99 members' add-account answers, end to end", () => {
  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), "g99-member-answers-"));
    mkdirSync(join(dataDir, "tmp"), { recursive: true });
    const claudeHome = join(dataDir, "claude-home");
    mkdirSync(claudeHome, { recursive: true });
    writeFileSync(join(claudeHome, "fake-auth.json"), JSON.stringify({ email: ADDRESS }));
    writeFileSync(join(dataDir, "config.json"), JSON.stringify({
      features: { smartSetupChoices: false },
      signIn: { admins: [BOSS], members: [ANA] },
      instances: {
        claude: { driver: "claudeAgent", displayName: "Claude", config: { cli: FAKE_CLI, configDir: claudeHome } },
        chatgpt: { driver: "codex", displayName: "ChatGPT", config: { authMode: "chatgpt-plan" } },
        antigravity: { driver: "antigravityAgent", displayName: "Antigravity" },
      },
    }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    registry.close();
    const port = await freePortBlock([0, 1]);
    base = `http://127.0.0.1:${port}`;
    const env = verificationServerEnvironment({ ...process.env, FAKE_CLAUDE_AUTH: "file" }, dataDir, port);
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

  it("answers an admin's add-account with the admin's copy", async () => {
    await expect.poll(async () => JSON.stringify((await api("GET", "/api/instances")).body.instances), { timeout: 20_000 }).toContain(ADDRESS);
    const added = await api("POST", "/api/instances/claude-accounts", { displayName: "Boss's Claude" });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(JSON.stringify(added.body.instances)).toContain(ADDRESS);
    expect(added.body.instances.find((instance: { instanceId: string }) => instance.instanceId === "claude")).toHaveProperty("cliDefault");
  });

  it.each([
    ["claude", { displayName: "Ana's Claude" }],
    ["chatgpt", { displayName: "Ana's ChatGPT" }],
    ["antigravity", { displayName: "Ana's Antigravity", sourceInstanceId: "antigravity" }],
  ])("answers a member's %s add-account with the member's copy, and lets them sign the new account in", async (group, body) => {
    const added = await api("POST", `/api/instances/${group}-accounts`, body, ANA);
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(added.body.instanceId).toMatch(new RegExp(`^${group}-`));
    expectMemberCopy(added.body.instances);
    expect(added.body.instances.map((instance: { instanceId: string }) => instance.instanceId)).toContain(added.body.instanceId);
    const status = await api("GET", `/api/instances/${added.body.instanceId}/auth/status?flowId=none`, undefined, ANA);
    expect(status.status).not.toBe(403);
    const complete = await api("POST", `/api/instances/${added.body.instanceId}/auth/complete`, { flowId: "none", code: "x" }, ANA);
    expect(complete.status).not.toBe(403);
  });

  it("keeps a ChatGPT account's sign-in method, and nothing else of it, in the member's account list", async () => {
    const admin = (await api("GET", "/api/instances")).body.instances.find((instance: { instanceId: string }) => instance.instanceId === "chatgpt");
    const member = await api("GET", "/api/instances", undefined, ANA);
    expectMemberCopy(member.body.instances);
    const chatgpt = member.body.instances.find((instance: { instanceId: string }) => instance.instanceId === "chatgpt");
    expect(admin.authentication.method).toEqual(expect.any(String));
    expect(chatgpt.authentication).toEqual({ method: admin.authentication.method });
    expect(member.body.instances.find((instance: { instanceId: string }) => instance.instanceId === "antigravity")).not.toHaveProperty("authentication");
  });

  it("still refuses a member's sign-in on a built-in account", async () => {
    expect((await api("POST", "/api/instances/antigravity/auth/complete", { flowId: "none", code: "x" }, ANA)).status).toBe(403);
    expect((await api("POST", "/api/instances/chatgpt/auth/start", {}, ANA)).status).toBe(403);
  });
});
