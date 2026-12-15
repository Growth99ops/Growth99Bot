import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { launchVerificationServer, verificationServerArgs, verificationServerEnvironment } from "../../scripts/control-omb.ts";
import { SessionRegistry } from "../../server/sessions.ts";
import { waitForExit } from "../../server/testing/cleanup.ts";
import { appendUsage, flushUsageLedger } from "../../server/usage-ledger.ts";

it("separates membership, bot reads and spend on the same provider across switches and restarts", async () => {
  const fixture = await launchVerificationServer();
  const { dataDir, url } = fixture.info;
  let child: ChildProcess | undefined;
  const start = async () => {
    const env = verificationServerEnvironment({}, dataDir, Number(new URL(url).port));
    child = spawn(process.execPath, verificationServerArgs(env), {
      cwd: fileURLToPath(new URL("../..", import.meta.url)), env, stdio: "ignore",
    });
    await expect.poll(async () => fetch(url + "/api/health").then(r => r.ok, () => false), { timeout: 25000 }).toBe(true);
  };
  try {
    await waitForExit(fixture.child, { signal: "SIGTERM" });
    const file = join(dataDir, "config.json");
    const email = "member@example.test";
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), signIn: { members: [email] } }));
    const sessions = new SessionRegistry({ file: join(dataDir, "sessions.json"), emailScopes: () => ["client"] });
    const token = sessions.issue({ label: "member", email, scopes: ["client"] }).token;
    sessions.close();
    await start();
    type Bot = { id: string; name: string; threadId: string; modelSelection: { instanceId: string } };
    const api = async <T = unknown>(path: string, body?: object, member = false, status = 200, method = body ? "POST" : "GET") => {
      const res = await fetch(url + path, {
        method, headers: { origin: url, "content-type": "application/json", ...(member ? { authorization: "Bearer " + token } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const result = await res.json();
      expect(res.status, path + " " + JSON.stringify(result).slice(0, 150)).toBe(status);
      return result as T;
    };
    const path = "/api/growth99/organizations";
    expect(await api(path + "?directory=1")).toMatchObject({ directory: [email] });
    expect(await api(path + "?directory=1", undefined, true)).not.toHaveProperty("directory");
    const create = async (name: string) => (await api<{ bot: Bot }>("/api/bots", { name, visibility: "everyone" }, false, 201)).bot;
    const first = await create("Original");
    const departments = "/api/growth99/department-access";
    type Policy = { roles: { name: string }[]; people: { members: string[] }; departments: { name: string }[] };
    const names = async () => (await api<Policy>(departments)).departments.map(d => d.name);
    await api("/api/sidebar-sections", { name: "Engineering", botIds: [first.id] });
    await api(departments + "/roles", { name: "DevOps", members: [email] }, false, 201);
    const { selected } = await api<{ selected: string }>(path, { name: "Studio", members: [] });
    await api("/api/bots/" + first.id, undefined, true);
    expect(await names()).toEqual([""]);
    const initial = await api<Policy>(departments);
    expect(initial.roles).toEqual([]);
    expect(initial.people.members).toEqual([]);
    const second = await create("Studio assistant");
    await api("/api/sidebar-sections", { name: "Engineering", botIds: [second.id] });
    await api("/api/sidebar-sections?section=Engineering", { name: "Creative" }, false, 200, "PATCH");
    expect(await names()).toEqual(["", "Creative"]);
    await api("/api/sidebar-sections", { name: "Intruder", botIds: [first.id] }, false, 404);
    expect(second.modelSelection.instanceId).toBe(first.modelSelection.instanceId);
    expect((await api<{ bots: Bot[] }>("/api/bots")).bots.map((b: { id: string }) => b.id)).toEqual([second.id]);
    await api("/api/bots/" + first.id, undefined, false, 404);
    await api("/api/bots/" + second.id, undefined, true, 404);
    await api(path + "/select", { id: selected }, true, 403);
    await api(path, { name: "Unauthorized", members: [] }, true, 403);
    await api(path, { name: " studio ", members: [] }, false, 409);
    const update = (members: string[]) => api(path, { id: selected, name: "Studio", members }, false, 200, "PUT");
    const people = "/api/growth99/organization-people";
    type Members = { people: { email: string; level: string; roles: string[]; departments: string[] }[] };
    const setPerson = (level: string, status = 200, member = false, extra = {}) =>
      api<Members>(people, { id: selected, email, level, ...extra }, member, status, "PUT");
    expect((await api<Members>(people)).people).toEqual([]);
    await setPerson("admin", 403, true);
    await setPerson("member", 409, false, { id: "growth99" });
    await setPerson("department-admin", 400, false, { departments: ["Engineering"] });
    await setPerson("member", 400, false, { roles: ["devops"] });
    await api(departments + "/roles", { name: "Design", members: [] }, false, 201);
    const assigned = await setPerson("department-admin", 200, false, { departments: ["Creative"], roles: ["design"] });
    expect(assigned.people).toMatchObject([{ email, level: "department-admin", departments: ["Creative"], roles: ["design"] }]);
    await api(path + "/select", { id: selected }, true);
    await api("/api/bots/" + second.id, undefined, true);
    await api("/api/threads/" + first.threadId + "/messages", undefined, true, 404);
    await api(departments, undefined, true);
    await setPerson("global");
    await api("/api/bots/" + second.id + "/tasks", { title: "Not allowed" }, true, 403);
    await setPerson("admin");
    await api(people, undefined, true);
    await setPerson("admin", 403, true);
    await api("/api/config", { signIn: {} }, true, 403, "PUT");
    await setPerson("remove");
    await api(people, undefined, true, 403);
    expect((await api<Members>(people)).people).toEqual([]);
    await update([email]);
    expect((await api<Members>(people)).people).toMatchObject([{ email, level: "member", departments: [], roles: [] }]);
    await update([]);
    await api("/api/bots/" + second.id, undefined, true, 404);
    for (const [bot, costUsd] of [[first, 4], [second, 7]] as const) {
      await appendUsage(dataDir, { botId: bot.id, botName: bot.name, threadId: bot.threadId,
        instanceId: "shared", driverKind: "test", model: "test", input: 10, output: 5, costUsd, trigger: { kind: "user" } });
    }
    await flushUsageLedger(dataDir);
    const day = new Date().toISOString().slice(0, 10);
    const range = "?from=" + day + "&to=" + day;
    const spend = async () => (await api<{ accounts: { shared: { costUsd: number } } }>("/api/growth99/usage/accounts" + range)).accounts.shared.costUsd;
    const csv = async () => (await fetch(url + "/api/usage.csv" + range)).text();
    const insights = async () => JSON.stringify(await api("/api/usage/insights" + range));
    expect(await csv()).toContain(second.name);
    expect(await csv()).not.toContain(first.name);
    expect(await insights()).toContain(second.id);
    expect(await insights()).not.toContain(first.id);
    expect(await spend()).toBe(7);
    await api(path + "/select", { id: "growth99" });
    expect(await names()).toEqual(["", "Engineering"]);
    expect((await api<Policy>(departments)).roles.map(r => r.name)).toEqual(["DevOps"]);
    expect(await spend()).toBe(4);
    expect(await csv()).toContain(first.name);
    expect(await csv()).not.toContain(second.name);
    expect(await insights()).toContain(first.id);
    expect(await insights()).not.toContain(second.id);
    await api(path + "/select", { id: selected });
    await waitForExit(child!, { signal: "SIGTERM" });
    await start();
    expect((await api<{ selected: string }>(path)).selected).toBe(selected);
    expect(await names()).toEqual(["", "Creative"]);
    expect(await spend()).toBe(7);
    await api("/api/bots/" + second.id);
  } finally {
    if (child) await waitForExit(child, { signal: "SIGTERM" });
    await fixture.close();
  }
}, 100_000);
