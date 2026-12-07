// A real server with the fake engine, four Antigravity accounts whose `agy usage` answers come from a fixture file, an
// admin and a member: the admin reads each account's limits, the member only the provider's combined numbers.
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
import { LIMITS_PATH } from "./limits.ts";
import { LIMITS_SUMMARY_PATH } from "./limits-summary.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FAKE_CLI = join(ROOT, "server", "testing", "fake-claude-cli.ts");
const BOSS = "boss@example.test";
const ANA = "ana@example.test";
const RESET = "2099-01-02T03:04:05.000Z";

/** `agy usage --json` as Google's CLI prints it, with an address the CLI may report. */
const agy = (weekly: number, fiveHour: number | null, email?: string) => ({
  status: "SUCCESS",
  command: { name: "usage", data: { ...(email ? { email } : {}), groups: [{ name: "Gemini Models", buckets: [
    { id: "gemini-weekly", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: weekly, reset_time: RESET },
    ...(fiveHour === null ? [] : [{ id: "gemini-5h", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: fiveHour, reset_time: "2099-01-01T10:00:00Z" }]),
  ] }] } },
});

const FIXTURE_ACCOUNTS = {
  "antigravity-0a1b2c3d-0000-4000-8000-000000000001": { name: "Ankur's Google", usage: agy(1, 0.99, "ankur.private@example.test") },
  "antigravity-0a1b2c3d-0000-4000-8000-000000000002": { name: "Kiran's Google", usage: agy(0.004, null) },
  "antigravity-0a1b2c3d-0000-4000-8000-000000000003": { name: "Support pool", usage: agy(0.666, 0.932) },
  "antigravity-0a1b2c3d-0000-4000-8000-000000000004": { name: "", usage: agy(1, null, "spare.account@example.test") },
};

let child: ChildProcess | undefined;
let dataDir = "";
let base = "";
const tokens: Record<string, string> = {};

const get = async (path: string, as: string): Promise<{ status: number; body: any; text: string }> => {
  const res = await fetch(`${base}${path}`, { headers: { authorization: `Bearer ${tokens[as]}` } });
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text || "{}") };
};

const posixOnly = describe.skipIf(process.platform === "win32" && !process.env.G99_E2E_FORCE);

posixOnly("Growth99 AI limits across a pool, end to end", () => {
  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), "g99-limits-summary-"));
    mkdirSync(join(dataDir, "tmp"), { recursive: true });
    const usageFile = join(dataDir, "agy-usage.json");
    writeFileSync(usageFile, JSON.stringify(Object.fromEntries(Object.entries(FIXTURE_ACCOUNTS).map(([id, account]) => [id, account.usage]))));
    writeFileSync(join(dataDir, "config.json"), JSON.stringify({
      features: { smartSetupChoices: false },
      signIn: { admins: [BOSS], members: [ANA] },
      instances: {
        claude: { driver: "claudeAgent", displayName: "Fixture", config: { cli: FAKE_CLI } },
        ...Object.fromEntries(Object.entries(FIXTURE_ACCOUNTS).map(([id, account]) => [id, { driver: "antigravityAgent", ...(account.name ? { displayName: account.name } : {}) }])),
      },
    }));
    const role = (email: string) => (email === BOSS ? ["admin", "client"] as const : ["client"] as const);
    const registry = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: (email) => [...role(email)] });
    for (const email of [BOSS, ANA]) tokens[email] = registry.issue({ label: email, email, scopes: [...role(email)] }).token;
    registry.close();
    const port = await freePortBlock([0, 1]);
    base = `http://127.0.0.1:${port}`;
    const env = { ...verificationServerEnvironment(process.env, dataDir, port), OMB_TEST_AGY_USAGE_FILE: usageFile };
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

  it("gives admins each account's limits and keeps them from members", async () => {
    const admin = await get(LIMITS_PATH, BOSS);
    expect(admin.status).toBe(200);
    expect(admin.body.providers.filter((row: { ok: boolean }) => row.ok)).toHaveLength(4);
    expect(admin.text).toContain("Kiran's Google");
    expect((await get(LIMITS_PATH, ANA)).status).toBe(403);
  });

  it("gives everyone the pool's combined numbers, and no name, address or id", async () => {
    const member = await get(LIMITS_SUMMARY_PATH, ANA);
    expect(member.status).toBe(200);
    const gemini = member.body.providers.find((provider: { driverKind: string }) => provider.driverKind === "antigravityAgent");
    expect(gemini).toMatchObject({ accounts: 4, reporting: 4, atLimit: 1 });
    expect(gemini.windows).toEqual([
      { section: "Gemini", label: "5-hour", left: 96, resetsAt: "2099-01-01T10:00:00.000Z", accounts: 2, atLimit: 0 },
      { section: "Gemini", label: "Weekly", left: 67, resetsAt: RESET, accounts: 4, atLimit: 1 },
    ]);
    for (const secret of ["example.test", "antigravity-0a1b", "Ankur", "Kiran", "Support pool", "Fixture"]) expect(member.text).not.toContain(secret);
    expect((await get(LIMITS_SUMMARY_PATH, BOSS)).body.providers).toEqual(member.body.providers);
  });
});
