// A real server, an admin, two members and a department admin: DevOps and Infra see only their own department's bots,
// everyone reads the title an admin set, and the DevOps department admin reaches DevOps alone.
import { spawn, type ChildProcess } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SessionRegistry } from "../../../server/sessions.ts";
import { removeTempDir, waitForExit } from "../../../server/testing/cleanup.ts";
import { freePortBlock } from "../../../server/testing/ports.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";
const RAJ = "raj@example.test";
const ANKUR = "ankur@example.test";
const BASE_PATH = "/api/growth99/department-access";

let child: ChildProcess;
let home: string;
let base = "";
let log = "";
const tokens: Record<string, string> = {};

const api = async (method: string, path: string, body?: unknown, as = BOSS): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${tokens[as]}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const botNames = async (as: string): Promise<string[]> => (await api("GET", "/api/bots", undefined, as)).body.bots.map((bot: { name: string }) => bot.name).sort();

async function start(): Promise<void> {
  const port = await freePortBlock([0, 1]);
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [join(ROOT, "server", "index.ts")], {
    cwd: ROOT,
    env: {
      ...(process.env.PATH ? { PATH: process.env.PATH } : {}),
      HOME: home, USERPROFILE: home, OMB_PORT: String(port), OMB_WEBHOOK_PORT: String(port + 1),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout!.on("data", (c) => (log += c));
  child.stderr!.on("data", (c) => (log += c));
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) throw new Error(`server never came up:\n${log}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

const posixOnly = describe.skipIf(process.platform === "win32" && !process.env.G99_E2E_FORCE);

posixOnly("Growth99 department access, end to end", () => {
  beforeAll(async () => {
    home = mkdtempSync(join(tmpdir(), "g99-department-access-"));
    const data = join(home, ".openmausbot");
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, "config.json"), JSON.stringify({ signIn: { admins: [BOSS], members: [ANA, RAJ, ANKUR] } }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(data, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA, RAJ, ANKUR]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    registry.close();
    await start();
    for (const [name, section] of [["Deployer", "DevOps"], ["Netbot", "Infra"], ["Helper", ""]] as const) {
      const created = await api("POST", "/api/bots", { name, ...(section ? { section } : {}) });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
    }
  }, 60_000);

  afterAll(async () => {
    if (child) await waitForExit(child, { signal: "SIGTERM" });
    if (home) await removeTempDir(home);
  });

  it("refuses members", async () => {
    expect((await api("GET", BASE_PATH, undefined, ANA)).status).toBe(403);
    expect((await api("POST", `${BASE_PATH}/roles`, { name: "Sneaky", members: [ANA] }, ANA)).status).toBe(403);
  });

  it("keeps upstream's branding for the super admin, never an admin invited by email or a member", async () => {
    expect((await api("GET", "/api/growth99/me", undefined, BOSS)).body).toMatchObject({ superAdmin: false });
    expect((await api("GET", "/api/growth99/me", undefined, ANA)).body).toMatchObject({ superAdmin: false });
  });

  it("lets members see Connected tools while connecting stays an admin's", async () => {
    const listed = await api("GET", "/api/connectors/connected", undefined, ANA);
    expect(listed.status).toBe(200);
    expect((await api("GET", "/api/connectors/catalog", undefined, ANA)).status).not.toBe(403);
    expect((await api("POST", "/api/connectors/gmail/authorize", {}, ANA)).status).toBe(403);
  });

  it("shows each member only their department's bots once roles are set", async () => {
    expect(await botNames(ANA)).toEqual(expect.arrayContaining(["Deployer", "Helper", "Netbot"]));

    const devops = await api("POST", `${BASE_PATH}/roles`, { name: "DevOps", members: [ANA] });
    const infra = await api("POST", `${BASE_PATH}/roles`, { name: "Infra", members: [RAJ] });
    expect(devops.status, JSON.stringify(devops.body)).toBe(201);
    expect(infra.status).toBe(201);
    expect((await api("PUT", `${BASE_PATH}/departments`, { department: "DevOps", roles: [devops.body.value.id] })).status).toBe(200);
    expect((await api("PUT", `${BASE_PATH}/departments`, { department: "Infra", roles: [infra.body.value.id] })).status).toBe(200);

    const ana = await botNames(ANA);
    const raj = await botNames(RAJ);
    expect(ana).toContain("Deployer");
    expect(ana).not.toContain("Netbot");
    expect(raj).toContain("Netbot");
    expect(raj).not.toContain("Deployer");
    expect(ana).toContain("Helper");
    expect(await botNames(BOSS)).toEqual(expect.arrayContaining(["Deployer", "Helper", "Netbot"]));

    const netbot = (await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === "Netbot");
    expect((await api("GET", `/api/bots/${netbot.id}`, undefined, ANA)).status).toBe(404);
  });

  it("follows a bot moved into another department", async () => {
    const helper = (await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === "Helper");
    expect((await api("PATCH", `/api/bots/${helper.id}`, { section: "Infra" })).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await botNames(ANA)).not.toContain("Helper");
    expect(await botNames(RAJ)).toContain("Helper");
  });

  it("gives bots back to everyone when a department's restriction is lifted", async () => {
    expect((await api("PUT", `${BASE_PATH}/departments`, { department: "Infra", roles: null })).status).toBe(200);
    expect(await botNames(ANA)).toEqual(expect.arrayContaining(["Helper", "Netbot"]));
  });

  it("lets admins set the title that everyone reads", async () => {
    expect((await api("GET", "/api/growth99/branding", undefined, ANA)).body).toEqual({ title: null, favicon: null });
    expect((await api("PUT", "/api/growth99/branding", { title: "Growth99 Bots" }, ANA)).status).toBe(403);
    expect((await api("PUT", "/api/growth99/branding", { title: "  Growth99   Bots " })).body).toEqual({ title: "Growth99 Bots", favicon: null });
    expect((await api("GET", "/api/growth99/branding", undefined, RAJ)).body).toEqual({ title: "Growth99 Bots", favicon: null });
    expect((await api("PUT", "/api/growth99/branding", { title: "x".repeat(61) })).status).toBe(400);
  });

  it("lets admins set the tab icon without touching the title", async () => {
    const icon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect((await api("PUT", "/api/growth99/branding", { favicon: icon }, ANA)).status).toBe(403);
    expect((await api("PUT", "/api/growth99/branding", { favicon: "https://example.com/x.png" })).status).toBe(400);
    expect((await api("PUT", "/api/growth99/branding", { favicon: icon })).body).toEqual({ title: "Growth99 Bots", favicon: icon });
    expect((await api("GET", "/api/growth99/branding", undefined, RAJ)).body).toEqual({ title: "Growth99 Bots", favicon: icon });
    expect((await api("PUT", "/api/growth99/branding", { favicon: null })).body).toEqual({ title: "Growth99 Bots", favicon: null });
  });

  it("lets a global viewer see every department but change nothing", async () => {
    expect(await botNames(RAJ)).not.toContain("Deployer");
    expect((await api("PUT", `${BASE_PATH}/viewers`, { email: RAJ, scope: "global" }, ANA)).status).toBe(403);
    expect((await api("PUT", `${BASE_PATH}/viewers`, { email: "@example.test", scope: "global" })).status).toBe(400);
    expect((await api("PUT", `${BASE_PATH}/viewers`, { email: RAJ, scope: "global" })).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await botNames(RAJ)).toEqual(expect.arrayContaining(["Deployer", "Helper", "Netbot"]));
    expect((await api("GET", "/api/growth99/me", undefined, RAJ)).body).toMatchObject({ viewOnly: true });
    expect((await api("GET", "/api/growth99/me", undefined, ANA)).body).toMatchObject({ viewOnly: false });

    const helper = (await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === "Helper");
    const refused = await api("POST", `/api/bots/${helper.id}/messages`, { text: "hello" }, RAJ);
    expect(refused.status).toBe(403);
    expect(refused.body.error).toContain("view-only");
    expect((await api("POST", `/api/bots/${helper.id}/read`, {}, RAJ)).status).not.toBe(403);

    expect((await api("PUT", `${BASE_PATH}/viewers`, { email: RAJ, scope: null })).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await botNames(RAJ)).not.toContain("Deployer");
    expect((await api("GET", "/api/growth99/me", undefined, RAJ)).body).toMatchObject({ viewOnly: false });
  });

  describe("a department admin", () => {
    const today = new Date().toISOString().slice(0, 10);
    const botId = async (name: string): Promise<string> => (await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === name).id;

    beforeAll(async () => {
      expect((await api("PUT", `${BASE_PATH}/departments`, { department: "DevOps", admins: [ANKUR] })).status).toBe(200);
      const usage = join(home, ".openmausbot", "usage");
      mkdirSync(usage, { recursive: true });
      const row = (id: string, name: string, section: string) => JSON.stringify({ at: new Date().toISOString(), botId: id, botName: name, threadId: `t-${id}`, instanceId: `engine-${section}`,
        driverKind: "claudeAgent", model: "m", input: 100, output: 10, costUsd: 0.5, trigger: { kind: "user", email: ANA }, section });
      appendFileSync(join(usage, `${today.slice(0, 7)}.jsonl`), `${row(await botId("Deployer"), "Deployer", "DevOps")}\n${row(await botId("Netbot"), "Netbot", "Infra")}\n`);
    });

    it("is told which departments they administer", async () => {
      expect((await api("GET", "/api/growth99/me", undefined, ANKUR)).body).toMatchObject({ admin: false, departmentAdmin: ["DevOps"] });
      expect((await api("GET", "/api/growth99/me", undefined, ANA)).body).toMatchObject({ departmentAdmin: [] });
    });

    it("reads their departments' usage only, and plain members read none", async () => {
      const query = `from=${today}&to=${today}&tz=UTC`;
      const scoped = await api("GET", `/api/growth99/usage/insights?${query}`, undefined, ANKUR);
      expect(scoped.status, JSON.stringify(scoped.body)).toBe(200);
      // Upstream books a free setup-suggestions turn per new bot here, so spend and bots tell the departments apart.
      expect(scoped.body.totals.costUsd).toBe(0.5);
      expect(scoped.body.bots.map((bot: { label: string }) => bot.label)).toEqual(["Deployer"]);
      expect((await api("GET", `/api/growth99/usage/insights?${query}`)).body.totals.costUsd).toBe(1);
      expect((await api("GET", "/api/growth99/usage/all-time?tz=UTC", undefined, ANKUR)).body.totals.costUsd).toBe(0.5);
      const accounts = Object.keys((await api("GET", `/api/growth99/usage/accounts?from=${today}&to=${today}`, undefined, ANKUR)).body.accounts);
      expect(accounts).toContain("engine-DevOps");
      expect(accounts).not.toContain("engine-Infra");
      expect((await api("GET", `/api/usage/insights?${query}`, undefined, ANKUR)).status).toBe(403);
      expect((await api("GET", "/api/plan-usage", undefined, ANKUR)).status).toBe(403);
      for (const path of [`/api/growth99/usage/insights?${query}`, "/api/growth99/usage/all-time?tz=UTC", `/api/growth99/usage/accounts?from=${today}&to=${today}`]) {
        expect((await api("GET", path, undefined, ANA)).status).toBe(403);
      }
    });

    it("adds a bot only to their own department, with its audience, and sets nothing an admin sets", async () => {
      const created = await api("POST", "/api/bots", { name: "Pager" }, ANKUR);
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.bot.section).toBe("DevOps");
      const pager = (await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === "Pager");
      expect(pager.visibility.people).toEqual(expect.arrayContaining([ANA, ANKUR]));
      expect(await botNames(RAJ)).not.toContain("Pager");
      expect((await api("POST", "/api/bots", { name: "Sneaky", section: "Infra" }, ANKUR)).status).toBe(403);
      expect((await api("POST", "/api/bots", { name: "Sneaky", visibility: "everyone" }, ANKUR)).status).toBe(403);
      expect((await api("POST", "/api/bots", { name: "Sneaky", settings: { approvalMode: "full" } }, ANKUR)).status).toBe(403);
      expect((await api("POST", "/api/bots", { name: "Sneaky" }, ANA)).status).toBe(403);
      expect(await botNames(BOSS)).not.toContain("Sneaky");
    });

    it("imports a template into their own department only", async () => {
      const files = { "team.mausteam.json": JSON.stringify({ format: "openmaus.team", version: 2, team: { name: "Ops kit", members: [{ key: "runner", name: "Runbook", appearance: { color: "silver" } }] } }) };
      expect((await api("POST", "/api/growth99/department-bots/import", { department: "Infra", files }, ANKUR)).status).toBe(403);
      expect((await api("POST", "/api/growth99/department-bots/import", { department: "DevOps", files }, ANA)).status).toBe(403);
      expect((await api("POST", "/api/growth99/department-bots/import", { department: "DevOps", path: home }, ANKUR)).status).toBe(403);
      const imported = await api("POST", "/api/growth99/department-bots/import", { department: "DevOps", files }, ANKUR);
      expect(imported.status, JSON.stringify(imported.body)).toBe(201);
      expect(imported.body.bots.map((bot: { name: string; section?: string }) => [bot.name, bot.section])).toEqual([["Runbook", "DevOps"]]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(await botNames(RAJ)).not.toContain("Runbook");
      expect((await api("GET", "/api/bots")).body.bots.find((bot: { name: string }) => bot.name === "Runbook").section).toBe("DevOps");
    });

    it("sees the names of their department's Vault entries, never values, and never Bitwarden", async () => {
      const save = (name: string, bots: unknown) => api("POST", "/api/vault/secrets", { name, value: "s3cr3t-value-123", bots });
      expect((await save("Deploy key", [await botId("Deployer")])).status).toBe(201);
      expect((await save("Infra key", [await botId("Netbot")])).status).toBe(201);
      expect((await save("Everyone key", "all")).status).toBe(201);
      const vault = await api("GET", "/api/growth99/department-vault", undefined, ANKUR);
      expect(vault.status, JSON.stringify(vault.body)).toBe(200);
      expect(vault.body.secrets.map((secret: { name: string }) => secret.name)).toEqual(["Deploy key"]);
      expect(JSON.stringify(vault.body)).not.toContain("s3cr3t");
      expect((await api("GET", "/api/growth99/department-vault", undefined, ANA)).status).toBe(403);
      for (const [method, path] of [["GET", "/api/logins/bitwarden"], ["POST", "/api/logins/bitwarden"], ["GET", "/api/logins/bitwarden-secrets"], ["GET", "/api/growth99/bitwarden/diagnosis"]] as const) {
        expect((await api(method, path, method === "POST" ? {} : undefined, ANKUR)).status, path).toBe(403);
      }
    });
  });

  it("records each change in the admin activity log", async () => {
    const activity = await api("GET", "/api/admin-activity");
    const actions = JSON.stringify(activity.body);
    expect(actions).toContain("department-access.role.create");
    expect(actions).toContain("department-access.department.update");
    expect(actions).toContain("branding.title.update");
    expect(actions).toContain("branding.favicon.update");
    expect(actions).toContain("department-access.viewer.update");
  });
});
