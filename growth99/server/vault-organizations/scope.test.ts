import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { RouteContext } from "../../../server/routes/pass.ts";
import { VaultStore } from "../../../server/vault-store.ts";
import { loginPlace, loginUsableBy } from "../../../shared/logins.ts";
import { startVaultOrganizations, VAULT_ORGANIZATIONS_DAMAGED, VAULT_ORGANIZATIONS_PATH } from "./scope.ts";

const ORGS = [{ id: "growth99", name: "Growth99" }, { id: "agency", name: "Agency" }];
const OWNER: Record<string, string> = { seo: "growth99", ads: "agency" };
const READER = { person: null, team: true };

let dir = "";
let close = () => {};
afterEach(() => {
  close();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

function start(file?: string) {
  dir = mkdtempSync(join(tmpdir(), "g99-vault-orgs-"));
  if (file !== undefined) {
    mkdirSync(join(dir, "growth99"), { recursive: true });
    writeFileSync(join(dir, "growth99", "vault-organizations.json"), file);
  }
  const vault = new VaultStore({ dataDir: dir });
  const login = vault.create({ ...loginPlace("analytics.google.com", [], false), username: "ga@example.com", password: "fake-pass", source: "settings", bots: "all" });
  const secret = vault.saveSecret({ name: "STRIPE_KEY", value: "fake-value", source: "settings", bots: "all" });
  const rows: unknown[] = [];
  const scope = startVaultOrganizations({
    dataDir: dir, organizationOf: (bot) => OWNER[bot] ?? "growth99", organizations: () => ORGS,
    itemExists: (id) => vault.get(id) !== null || vault.secret(id) !== null, record: (_ctx, row) => { rows.push(row); },
  });
  close = scope.close;
  const call = async (method: string, body?: unknown) => {
    let answer = { status: 0, body: {} as any };
    await scope.routes({ req: { headers: { "content-type": "application/json" } }, res: { setHeader() {} }, path: VAULT_ORGANIZATIONS_PATH, method,
      json: (_res: unknown, status: number, value: unknown) => { answer = { status, body: value }; }, readBody: async () => body } as unknown as RouteContext);
    return answer;
  };
  const uses = (bot: string) => ({
    login: vault.usableFor("analytics.google.com", bot).length > 0,
    site: vault.sitesFor(bot).length > 0,
    secret: vault.usableSecret("STRIPE_KEY", bot, "ref", READER) !== null,
    names: vault.secretNamesFor(bot, READER).length > 0,
  });
  return { vault, login, secret, rows, call, uses };
}

const kept = (id: string): { bots: "all" } => ({ id, bots: "all" }) as { bots: "all" };
const ALL = { login: true, site: true, secret: true, names: true };
const NONE = { login: false, site: false, secret: false, names: false };

describe("which organizations may use a Vault item", () => {
  it("gives a new item to every organization", async () => {
    const { uses, call } = start();
    expect(uses("seo")).toEqual(ALL);
    expect(uses("ads")).toEqual(ALL);
    expect((await call("GET")).body).toEqual({ organizations: ORGS, items: {}, error: null });
  });

  it("keeps a login and a secret to the organizations chosen, even when given to every bot", async () => {
    const { login, secret, call, uses, rows } = start();
    expect((await call("PUT", { id: login.id, organizations: ["growth99"] })).status).toBe(200);
    expect((await call("PUT", { id: secret.id, organizations: ["growth99"] })).body.items).toEqual({ [login.id]: ["growth99"], [secret.id]: ["growth99"] });
    expect(uses("seo")).toEqual(ALL);
    expect(uses("ads")).toEqual(NONE);
    expect(loginUsableBy(kept(login.id), "ads--room-launch")).toBe(false);
    expect(loginUsableBy(kept(login.id), ["seo", "ads"])).toBe(false);
    expect(rows).toContainEqual({ action: "vault-organizations.update", target: { kind: "vault-item", id: login.id }, before: { organizations: "all" }, after: { organizations: ["growth99"] } });
  });

  it("goes back to every organization when every one is chosen, or none is named", async () => {
    const { login, secret, call, uses } = start();
    await call("PUT", { id: login.id, organizations: ["agency"] });
    await call("PUT", { id: secret.id, organizations: ["agency"] });
    expect(uses("seo")).toEqual(NONE);
    await call("PUT", { id: login.id, organizations: ["agency", "growth99"] });
    expect((await call("PUT", { id: secret.id, organizations: null })).body.items).toEqual({});
    expect(uses("seo")).toEqual(ALL);
  });

  it("refuses an unknown item, an unknown organization and an empty choice", async () => {
    const { login, call } = start();
    expect((await call("PUT", { id: "nope", organizations: ["growth99"] })).status).toBe(400);
    expect((await call("PUT", { id: login.id, organizations: ["elsewhere"] })).status).toBe(400);
    expect((await call("PUT", { id: login.id, organizations: [] })).status).toBe(400);
    expect((await call("PATCH", { id: login.id })).status).toBe(405);
  });

  it("closes every item while its file is damaged, and refuses changes", async () => {
    const { login, call, uses } = start("{ not json");
    expect(uses("seo")).toEqual(NONE);
    expect((await call("GET")).body.error).toBe(VAULT_ORGANIZATIONS_DAMAGED);
    expect((await call("PUT", { id: login.id, organizations: null })).status).toBe(409);
  });

  it("keeps its choices after a restart", async () => {
    const { login, call } = start();
    await call("PUT", { id: login.id, organizations: ["growth99"] });
    close();
    const again = startVaultOrganizations({
      dataDir: dir, organizationOf: (bot) => OWNER[bot] ?? "growth99", organizations: () => ORGS, itemExists: () => true, record: () => {},
    });
    close = again.close;
    expect(loginUsableBy(kept(login.id), "ads")).toBe(false);
    expect(loginUsableBy(kept(login.id), "seo")).toBe(true);
  });
});
