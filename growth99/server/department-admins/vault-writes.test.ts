import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loginPlace } from "../../../shared/logins.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";
import type { RouteContext } from "../../../server/routes/pass.ts";
import type { SessionRecord } from "../../../server/sessions.ts";
import { TEAM_READER, VaultStore } from "../../../server/vault-store.ts";
import type { AuditRow } from "../department-access/service.ts";
import type { DepartmentScope } from "./scope.ts";
import { createDepartmentVaultRoutes, DEPARTMENT_VAULT_ERRORS } from "./vault.ts";

const session = (email: string, admin = false): RequestAuth =>
  ({ kind: "session", via: "bearer", scopes: admin ? ["admin", "client"] : ["client"], session: { email } as SessionRecord });

const DEPARTMENTS: Record<string, string[]> = { "dev@example.com": ["DevOps"] };
const BOTS: Record<string, string[]> = { DevOps: ["deployer", "builder"], Infra: ["netbot"] };
const scope: DepartmentScope = {
  departmentsOf: (auth) => (auth.kind === "session" && !auth.scopes.includes("admin") ? DEPARTMENTS[auth.session.email ?? ""] ?? [] : []),
  manages: () => false,
  botIds: (departments) => new Set(departments.flatMap((name) => BOTS[name] ?? [])),
  visibilityOf: () => null,
};

let dir: string;
let vault: VaultStore;
let rows: AuditRow[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "g99-department-vault-"));
  vault = new VaultStore({ dataDir: dir });
  rows = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function call(method: string, path: string, body?: unknown, auth = session("dev@example.com")) {
  let status = 0;
  let answer: any;
  const ctx = {
    req: { headers: { "content-type": "application/json" } }, res: { setHeader() {} }, path, method, auth, url: new URL(`http://x${path}`),
    json: (_res: unknown, code: number, value: unknown) => { status = code; answer = value; },
    readBody: async () => body,
  } as unknown as RouteContext;
  await createDepartmentVaultRoutes({ scope, vault, record: (_ctx, row) => rows.push(row) })(ctx);
  return { status, answer };
}

describe("a department admin keeping their departments' Vault", () => {
  it("adds a secret for their bots, changes it and deletes it, never seeing a value", async () => {
    const added = await call("POST", "/api/growth99/department-vault/secrets", { name: "DEPLOY_KEY", value: "s3cret", bots: ["deployer"] });
    expect(added.status).toBe(201);
    expect(added.answer.secrets).toEqual([expect.objectContaining({ name: "DEPLOY_KEY", bots: ["deployer"], editable: true })]);
    expect(JSON.stringify(added.answer)).not.toContain("s3cret");
    const id = added.answer.secrets[0].id;
    const changed = await call("PATCH", `/api/growth99/department-vault/secrets/${id}`, { value: "n3w", bots: ["deployer", "builder"] });
    expect(changed.status).toBe(200);
    expect(vault.secret(id)).toMatchObject({ value: "n3w", bots: ["deployer", "builder"] });
    expect((await call("DELETE", `/api/growth99/department-vault/secrets/${id}`)).status).toBe(200);
    expect(vault.secret(id)).toBeNull();
    expect(rows.map((row) => row.action)).toEqual(["department-vault.secret.create", "department-vault.secret.update", "department-vault.secret.delete"]);
    expect(JSON.stringify(rows)).not.toMatch(/s3cret|n3w/);
  });

  it("refuses every bot, another department's bot and no bot", async () => {
    for (const bots of ["all", ["netbot"], ["deployer", "netbot"], [], undefined]) {
      const answer = await call("POST", "/api/growth99/department-vault/secrets", { name: "K", value: "v", bots });
      expect(answer).toMatchObject({ status: 400, answer: { error: DEPARTMENT_VAULT_ERRORS.bots } });
    }
    expect(vault.listSecrets(TEAM_READER)).toEqual([]);
  });

  it("leaves an item shared with another department or every bot to an admin, and hides another department's", async () => {
    const shared = vault.saveSecret({ name: "SHARED", value: "v", bots: ["deployer", "netbot"], source: "settings" });
    const everyone = vault.saveSecret({ name: "ALL", value: "v", bots: "all", source: "settings" });
    const infra = vault.saveSecret({ name: "INFRA", value: "v", bots: ["netbot"], source: "settings" });
    expect((await call("GET", "/api/growth99/department-vault")).answer.secrets).toEqual([expect.objectContaining({ id: shared.id, bots: ["deployer"], editable: false })]);
    expect(await call("DELETE", `/api/growth99/department-vault/secrets/${shared.id}`)).toMatchObject({ status: 403, answer: { error: DEPARTMENT_VAULT_ERRORS.notYours } });
    expect(await call("PATCH", `/api/growth99/department-vault/secrets/${shared.id}`, { value: "x" })).toMatchObject({ status: 403 });
    expect((await call("DELETE", `/api/growth99/department-vault/secrets/${everyone.id}`)).status).toBe(404);
    expect((await call("PATCH", `/api/growth99/department-vault/secrets/${infra.id}`, { value: "x" })).status).toBe(404);
    expect(vault.secret(shared.id)?.value).toBe("v");
    expect(vault.secret(infra.id)?.value).toBe("v");
  });

  it("cannot move their own secret to another department's bot", async () => {
    const own = vault.saveSecret({ name: "MINE", value: "v", bots: ["deployer"], source: "settings" });
    expect((await call("PATCH", `/api/growth99/department-vault/secrets/${own.id}`, { bots: ["netbot"] })).status).toBe(400);
    expect((await call("PATCH", `/api/growth99/department-vault/secrets/${own.id}`, { bots: "all" })).status).toBe(400);
    expect(vault.secret(own.id)?.bots).toEqual(["deployer"]);
  });

  it("leaves a key an MCP server uses to an admin", async () => {
    const key = vault.saveSecret({ name: "MCP", value: "v", bots: ["deployer"], source: "settings" });
    vault.grantMcpKeys("linear", [key.id]);
    expect(await call("DELETE", `/api/growth99/department-vault/secrets/${key.id}`)).toMatchObject({ status: 409, answer: { error: DEPARTMENT_VAULT_ERRORS.mcpKey } });
  });

  it("adds, changes and deletes a login for their bots, never answering its username or password", async () => {
    const added = await call("POST", "/api/growth99/department-vault/logins", { site: "aws.amazon.com", username: "ops@example.com", password: "pw-1", bots: ["deployer"] });
    expect(added.status).toBe(201);
    const login = added.answer.logins[0];
    expect(login).toMatchObject({ bots: ["deployer"], editable: true, hasTotp: false });
    expect(JSON.stringify(added.answer)).not.toMatch(/ops@example|pw-1/);
    expect((await call("PATCH", `/api/growth99/department-vault/logins/${login.id}`, { password: "pw-2" })).status).toBe(200);
    expect(vault.get(login.id)?.password).toBe("pw-2");
    expect((await call("DELETE", `/api/growth99/department-vault/logins/${login.id}`)).status).toBe(200);
    expect(vault.get(login.id)).toBeNull();
  });

  it("does not overwrite another department's login by saving the same account", async () => {
    const infra = vault.create({ ...loginPlace("aws.amazon.com", [], false), username: "ops@example.com", password: "infra-pw", source: "settings", bots: ["netbot"] });
    const answer = await call("POST", "/api/growth99/department-vault/logins", { site: "aws.amazon.com", username: "OPS@example.com", password: "mine", bots: ["deployer"] });
    expect(answer).toMatchObject({ status: 409, answer: { error: DEPARTMENT_VAULT_ERRORS.loginTaken } });
    expect(vault.get(infra.id)).toMatchObject({ password: "infra-pw", bots: ["netbot"] });
  });

  it("is refused to admins and plain members", async () => {
    expect((await call("POST", "/api/growth99/department-vault/secrets", { name: "K", value: "v", bots: ["deployer"] }, session("boss@example.com", true))).status).toBe(403);
    expect((await call("POST", "/api/growth99/department-vault/secrets", { name: "K", value: "v", bots: ["deployer"] }, session("member@example.com"))).status).toBe(403);
    expect(vault.listSecrets(TEAM_READER)).toEqual([]);
  });
});
