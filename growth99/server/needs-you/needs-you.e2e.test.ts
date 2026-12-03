// A real server with an admin and a member who sees only DevOps: each one's Needs you lists the failed automations of
// the bots they may see, and the count matches the items.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SessionRegistry } from "../../../server/sessions.ts";
import { removeTempDir, waitForExit } from "../../../server/testing/cleanup.ts";
import { freePortBlock } from "../../../server/testing/ports.ts";
import { NEEDS_YOU_PATH } from "../../shared/needs-you.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";

let child: ChildProcess | undefined;
let home = "";
let data = "";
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

async function start(): Promise<void> {
  const port = await freePortBlock([0, 1]);
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [join(ROOT, "server", "index.ts")], {
    cwd: ROOT,
    env: { ...(process.env.PATH ? { PATH: process.env.PATH } : {}), HOME: home, USERPROFILE: home, OMB_PORT: String(port), OMB_WEBHOOK_PORT: String(port + 1) },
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

async function stop(): Promise<void> {
  if (child) await waitForExit(child, { signal: "SIGTERM" });
  child = undefined;
}

function failingRoutine(id: string, name: string, botId: string, error: string) {
  const at = Date.now() - 60 * 60_000;
  return {
    routine: { id, name, prompt: "Check things", target: "bot", botId, runOn: "maus", enabled: true, schedule: { type: "interval", everyMinutes: 1440, anchorAt: at },
      attachments: [], nextRunAt: Date.now() + 86_400_000, createdAt: at, updatedAt: at },
    run: { id: `${id}-run`, routineId: id, routineName: name, target: "bot", botId, runOn: "maus", scheduledFor: at, status: "failed", manual: false,
      startedAt: at, finishedAt: at + 1000, createdAt: at, triggerSource: "schedule", attachments: [], error },
  };
}

const posixOnly = describe.skipIf(process.platform === "win32");

posixOnly("Growth99 Needs you, end to end", () => {
  beforeAll(async () => {
    home = mkdtempSync(join(tmpdir(), "g99-needs-you-"));
    data = join(home, ".openmausbot");
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, "config.json"), JSON.stringify({ signIn: { admins: [BOSS], members: [ANA] } }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(data, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    registry.close();
    await start();
    const ids: Record<string, string> = {};
    for (const [name, section] of [["Deployer", "DevOps"], ["Netbot", "Infra"]] as const) {
      const created = await api("POST", "/api/bots", { name, section });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      ids[name] = created.body.bot?.id ?? created.body.id;
    }
    const devops = await api("POST", "/api/growth99/department-access/roles", { name: "DevOps", members: [ANA] });
    expect((await api("PUT", "/api/growth99/department-access/departments", { department: "DevOps", roles: [devops.body.value.id] })).status).toBe(200);
    const infra = await api("POST", "/api/growth99/department-access/roles", { name: "Infra", members: [] });
    expect((await api("PUT", "/api/growth99/department-access/departments", { department: "Infra", roles: [infra.body.value.id] })).status).toBe(200);
    await stop();
    const file = join(data, "routines.json");
    let saved: Record<string, unknown> = { version: 1, routines: [], runs: [] };
    try { saved = JSON.parse(readFileSync(file, "utf8")); } catch { /* none yet */ }
    const deploy = failingRoutine("r-deploy", "Nightly deploy", ids.Deployer!, "Model 'gemini-3.8-flash' is not available for the current authentication mode.");
    const dns = failingRoutine("r-dns", "DNS tickets", ids.Netbot!, "401 Unauthorized");
    writeFileSync(file, JSON.stringify({ ...saved, routines: [deploy.routine, dns.routine], runs: [deploy.run, dns.run] }));
    await start();
  }, 90_000);

  afterAll(async () => {
    await stop();
    if (home) await removeTempDir(home);
  });

  it("gives the admin every failed automation, with counts that add up", async () => {
    const answer = await api("GET", NEEDS_YOU_PATH);
    expect(answer.status, log).toBe(200);
    const fixes = answer.body.items.filter((item: { kind: string }) => item.kind === "fix").map((item: { id: string }) => item.id).sort();
    expect(fixes).toEqual(expect.arrayContaining(["fix:r-deploy", "fix:r-dns"]));
    expect(answer.body.total).toBe(answer.body.items.length);
    expect(answer.body.parts.answers + answer.body.parts.approvals + answer.body.parts.fixes).toBe(answer.body.total);
    expect(answer.body.items.find((item: { id: string }) => item.id === "fix:r-deploy")).toMatchObject({ title: "Nightly deploy failed", detail: "The AI model it uses is not available" });
  });

  it("gives a member only what they may see", async () => {
    const answer = await api("GET", NEEDS_YOU_PATH, undefined, ANA);
    expect(answer.status).toBe(200);
    const ids = answer.body.items.map((item: { id: string }) => item.id);
    expect(ids).toContain("fix:r-deploy");
    expect(ids).not.toContain("fix:r-dns");
    expect(answer.body.total).toBe(ids.length);
  });

  it("answers reads only", async () => {
    expect((await api("POST", NEEDS_YOU_PATH, {})).status).not.toBe(200);
  });
});
