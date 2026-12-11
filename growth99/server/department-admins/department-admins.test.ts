import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { RequestAuth } from "../../../server/request-auth.ts";
import type { SessionRecord } from "../../../server/sessions.ts";
import type { UsageRow } from "../../../server/usage-ledger.ts";
import type { LoginSummary } from "../../../shared/logins.ts";
import type { VaultSecret } from "../../../shared/vault.ts";
import { writePolicy } from "../department-access/file.ts";
import { EMPTY_POLICY } from "../department-access/policy.ts";
import { createUsageAccess, departmentRows } from "../usage/access.ts";
import { chosenDepartment, departmentBotBody } from "./bot-create.ts";
import { departmentOnly, templateRefusal, type Template } from "./bot-routes.ts";
import { createDepartmentScope } from "./scope.ts";
import { departmentVault } from "./vault.ts";

const session = (email: string, admin = false): RequestAuth =>
  ({ kind: "session", via: "bearer", scopes: admin ? ["admin", "client"] : ["client"], session: { email } as SessionRecord });

const bots = [{ id: "deployer", section: "DevOps" }, { id: "netbot", section: "Infra" }, { id: "helper" }];
const dirs: string[] = [];
const dataDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "g99-department-admins-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function scopeWith(admins: Record<string, string[]>, teamCloud = false) {
  const dir = dataDir();
  writePolicy(dir, { ...EMPTY_POLICY, roles: [], managed: {}, departments: Object.fromEntries(Object.keys(admins).map((name) => [name, []])), admins });
  return { dir, scope: createDepartmentScope({ dataDir: dir, teamCloud, bots: () => bots, sections: () => ["DevOps", "Infra"] }) };
}

describe("department scope", () => {
  it("names the departments a member administers, and none for admins or anyone else", () => {
    const { scope } = scopeWith({ DevOps: ["ankur@acme.com"] });
    expect(scope.departmentsOf(session("Ankur@Acme.com"))).toEqual(["DevOps"]);
    expect(scope.departmentsOf(session("ankur@acme.com", true))).toEqual([]);
    expect(scope.departmentsOf(session("raj@acme.com"))).toEqual([]);
    expect(scope.departmentsOf({ kind: "loopback", scopes: ["admin", "client"] })).toEqual([]);
    expect(scope.manages(session("ankur@acme.com"), "DevOps")).toBe(true);
    expect(scope.manages(session("ankur@acme.com"), "Infra")).toBe(false);
    expect([...scope.botIds(["DevOps"])]).toEqual(["deployer"]);
  });

  it("reads the policy on every request and fails closed when it is damaged", () => {
    const { dir, scope } = scopeWith({ DevOps: ["ankur@acme.com"] });
    writePolicy(dir, { ...EMPTY_POLICY, roles: [], managed: {}, departments: {} });
    expect(scope.departmentsOf(session("ankur@acme.com"))).toEqual([]);
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(join(dir, "growth99", "department-access.json"), "{ not json");
    expect(scope.departmentsOf(session("ankur@acme.com"))).toEqual([]);
    expect(scope.visibilityOf("DevOps")).toBeNull();
  });

  it("is off on a Team Cloud and for departments that no longer exist", () => {
    expect(scopeWith({ DevOps: ["ankur@acme.com"] }, true).scope.departmentsOf(session("ankur@acme.com"))).toEqual([]);
    expect(scopeWith({ Gone: ["ankur@acme.com"] }).scope.departmentsOf(session("ankur@acme.com"))).toEqual([]);
  });
});

describe("a department admin's new bot", () => {
  const visibility = (department: string) => (department === "DevOps" ? { people: ["ankur@acme.com"] } : null);

  it("passes who the bot is and how it looks, in their department, with its audience and no defaults", () => {
    expect(departmentBotBody({ name: "Pager", title: "On call", color: "blue" }, ["DevOps"], visibility)).toEqual({
      ok: true, department: "DevOps",
      body: { name: "Pager", title: "On call", section: "DevOps", useDefaults: false, settings: { color: "blue" }, visibility: { people: ["ankur@acme.com"] } },
    });
  });

  it("refuses anything an admin sets, and other departments", () => {
    for (const key of ["visibility", "settings", "reportsTo", "preset", "id", "threadId", "useDefaults", "soul", "computer"]) {
      expect(departmentBotBody({ name: "x", [key]: "anything" }, ["DevOps"], visibility)).toMatchObject({ ok: false, status: 403 });
    }
    expect(departmentBotBody({ name: "x", section: "Infra" }, ["DevOps"], visibility)).toMatchObject({ ok: false, status: 403 });
    expect(departmentBotBody({ name: "x" }, ["DevOps", "Infra"], visibility)).toMatchObject({ ok: false, status: 400 });
  });

  it("takes General only from someone who administers it", () => {
    expect(chosenDepartment("", ["DevOps"])).toMatchObject({ ok: false, status: 403 });
    expect(chosenDepartment("  ", [""])).toEqual({ ok: true, department: "" });
    expect(chosenDepartment(undefined, ["DevOps"])).toEqual({ ok: true, department: "DevOps" });
  });
});

describe("a department admin's usage", () => {
  const row = (botId: string, section?: string) => ({ botId, ...(section === undefined ? {} : { section }) }) as UsageRow;

  it("keeps the turns of bots in their departments now, and deleted bots' turns booked there", () => {
    const rows = [row("deployer", "Infra"), row("netbot", "DevOps"), row("gone", "DevOps"), row("gone2", "Infra"), row("helper")];
    expect(departmentRows(rows, ["DevOps"], bots).map((kept) => kept.botId)).toEqual(["deployer", "gone"]);
  });

  it("gives admins every row, department admins theirs, and nobody else any", () => {
    const access = createUsageAccess({ departmentsOf: (auth) => (auth.kind === "session" && auth.session.email === "ankur@acme.com" ? ["DevOps"] : []) }, () => bots);
    const rows = [row("deployer"), row("netbot")];
    expect(access.filterFor(session("boss@acme.com", true))?.(rows)).toHaveLength(2);
    expect(access.filterFor(session("ankur@acme.com"))?.(rows).map((kept) => kept.botId)).toEqual(["deployer"]);
    expect(access.filterFor(session("raj@acme.com"))).toBeNull();
  });
});

describe("a department admin's Vault", () => {
  const secret = (id: string, bots: VaultSecret["bots"]): VaultSecret => ({ id, name: id, source: "settings", bots, createdAt: 1, updatedAt: 2 });
  const login = (id: string, bots: LoginSummary["bots"], source: LoginSummary["source"] = "card"): LoginSummary =>
    ({ id, site: `${id}.example`, hosts: [], exactHost: false, username: "secret-user", hasTotp: false, source, bots, createdAt: 1 });

  it("lists names of entries kept to their bots, narrowed to their bots, never values, everyone's or linked ones", () => {
    const own = new Set(["deployer"]);
    const listed = departmentVault(
      [secret("deploy-key", ["deployer", "netbot"]), secret("infra-key", ["netbot"]), secret("global", "all")],
      [login("aws", ["deployer"]), login("bw", ["deployer"], "bitwarden"), login("op", ["deployer"], "1password"), login("all", "all")],
      own,
    );
    expect(listed.secrets).toEqual([{ id: "deploy-key", name: "deploy-key", bots: ["deployer"], editable: false, createdAt: 1, updatedAt: 2 }]);
    expect(listed.logins).toEqual([{ id: "aws", site: "aws.example", bots: ["deployer"], editable: true, hasTotp: false, createdAt: 1 }]);
    expect(JSON.stringify(listed)).not.toContain("secret-user");
  });
});

describe("templates for a department admin", () => {
  const pkg = (over: Record<string, unknown>): Template => ({ kind: "package", document: { package: { agents: [{ key: "a" }], team: { name: "T" }, ...over } } } as unknown as Template);

  it("refuses what reaches past their department", () => {
    expect(templateRefusal(pkg({}))).toBeNull();
    expect(templateRefusal(pkg({ connections: [{}] }))).toMatch(/shared apps/);
    expect(templateRefusal(pkg({ rooms: [{}] }))).toMatch(/group chats/);
    expect(templateRefusal(pkg({ team: { name: "T", leader: "a" } }))).toMatch(/team lead/);
    expect(templateRefusal(pkg({ presets: [{}] }))).toMatch(/preset/);
    expect(templateRefusal(pkg({ agents: [] }))).toMatch(/no bots/);
  });

  it("takes away every server-wide write from the importer", () => {
    const writes: string[] = [];
    const deps = departmentOnly({
      mcp: { servers: () => ({}), refusal: () => undefined, persist: () => writes.push("mcp") },
      sections: { writeBrief: () => writes.push("brief") },
      presets: {}, broadcast: () => writes.push("broadcast"),
    } as never);
    expect(() => deps.mcp.persist({})).toThrow();
    deps.sections.writeBrief("DevOps", "text");
    expect(deps.presets).toBeUndefined();
    expect(deps.broadcast).toBeUndefined();
    expect(writes).toEqual([]);
  });
});
