import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BotLogins } from "../../../server/bot-logins.ts";
import { BitwardenLogins } from "../../../server/host/bitwarden-vault.ts";
import { chooseLogin, prepareFillLogin } from "../../../server/login-choose.ts";
import { fillLogin, type FillLoginDeps } from "../../../server/login-fill.ts";
import type { OnePasswordLogins } from "../../../server/onepassword.ts";
import type { RouteContext } from "../../../server/routes/pass.ts";
import { removeTempDir } from "../../../server/testing/cleanup.ts";
import { fakeBw, type FakeBwItem } from "../../../server/testing/fake-bw.ts";
import type { VaultStore } from "../../../server/vault-store.ts";
import { findLinkedSecret } from "../../../server/vault/providers.ts";
import { BITWARDEN_ACCESS_PATH, bitwardenAccessFile, bitwardenBots, bitwardenItemId, createBitwardenAccessRoutes, startBitwardenAccess } from "./access.ts";

const CREDENTIALS = { serverUrl: "https://vault.bitwarden.com", clientId: "user.0f3c1a2b-fake", clientSecret: "fake-client-secret-xyz", password: "fake-Master-Passw0rd" };
const PAGE = "https://accounts.google.com/signin";
const google = (id: string, name: string, username: string): FakeBwItem =>
  ({ id, name, type: 1, login: { uris: [{ uri: "https://accounts.google.com" }], username, password: `fake-pass-${id}` } });

let dataDir = "";
let items: FakeBwItem[] = [];
let clock = 0;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "g99-bw-access-"));
  clock = 1_000_000;
  items = [google("i-seo", "Search Console", "seo@example.test"), google("i-ads", "Google Ads", "ads@example.test"),
    { id: "i-note", name: "Deploy note", type: 2, notes: "fake-note" }];
  startBitwardenAccess(dataDir);
});
afterEach(async () => {
  startBitwardenAccess(mkdtempSync(join(dataDir, "none-")));
  await removeTempDir(dataDir);
});

async function connected() {
  const vault = new BitwardenLogins({ credentials: () => CREDENTIALS, run: fakeBw({ ...CREDENTIALS, email: "bot@example.test", items }).run, now: () => clock });
  await vault.refresh();
  const store = { usableFor: () => [], sitesFor: () => [], secretNamesFor: () => [] } as unknown as VaultStore;
  const onePassword = { id: "1password", items: () => [], fresh: async () => {} } as unknown as OnePasswordLogins;
  const bots = [{ id: "seo" }, { id: "ads" }, { id: "mate-a", browserProfile: "shared" }, { id: "mate-b", browserProfile: "shared" }];
  return { vault, logins: new BotLogins(store, onePassword, () => bots, () => {}, vault) };
}

async function call(method: string, body?: unknown, deps: { exists?: (id: string) => boolean } = {}) {
  const rows: unknown[] = [];
  let answer = { status: 0, body: {} as any };
  const route = createBitwardenAccessRoutes({ botExists: deps.exists ?? ((id) => ["seo", "ads"].includes(id)), record: (_ctx, row) => { rows.push(row); } });
  await route({ req: { headers: { "content-type": "application/json" } }, res: { setHeader() {} }, path: BITWARDEN_ACCESS_PATH, method,
    json: (_res: unknown, status: number, value: unknown) => { answer = { status, body: value }; }, readBody: async () => body } as unknown as RouteContext);
  return { ...answer, rows };
}

const fillAs = async (logins: BotLogins, bot: string, username?: string) => fillLogin({
  username, botId: bot, submit: true,
  candidates: (host, url) => logins.candidates(bot, host, url, username), available: async () => logins.sitesFor(bot),
}, { engine: async (args: string[]) => (args[0] === "get" ? { url: PAGE } : null), remember: () => {} } as unknown as FillLoginDeps);

describe("which bots may use a Bitwarden item", () => {
  it("keeps a login to its chosen bots when filling, listing and matching a page", async () => {
    const { vault, logins } = await connected();
    expect(await call("PUT", { id: "bitwarden:i-seo:google.com", bots: ["seo"] })).toMatchObject({ status: 200, body: { bots: ["seo"] } });
    expect((await logins.candidates("seo", "accounts.google.com", PAGE)).map((login) => login.username).sort()).toEqual(["ads@example.test", "seo@example.test"]);
    expect((await logins.candidates("ads", "accounts.google.com", PAGE)).map((login) => login.username)).toEqual(["ads@example.test"]);
    expect(logins.sitesFor("ads").map((login) => login.name)).toEqual(["Google Ads"]);
    expect(vault.items().find((item) => item.id === "bitwarden:i-seo:google.com")).toMatchObject({ name: "Search Console", bots: ["seo"] });
    expect((await fillAs(logins, "ads", "seo@example.test")).text).toContain("No saved login for accounts.google.com has the username");
  });

  it("keeps a secret to its chosen bots, by name and by reference", async () => {
    const { vault } = await connected();
    expect(findLinkedSecret([vault], "Deploy note", "ads")).not.toBeNull();
    await call("PUT", { id: "bitwarden:i-note", bots: ["seo"] });
    for (const name of ["Deploy note", "bw://i-note", "bw://Deploy note/notes"]) {
      expect(findLinkedSecret([vault], name, "ads"), name).toBeNull();
      expect(findLinkedSecret([vault], name, "seo"), name).not.toBeNull();
    }
    await call("PUT", { id: "bitwarden:i-seo:google.com", bots: ["seo"] });
    expect(findLinkedSecret([vault], "bw://i-seo/password", "ads")).toBeNull();
  });

  it("stops a key an MCP server already uses once its bots are narrowed", async () => {
    const { logins } = await connected();
    const read = await logins.linkedSecret("bw://i-seo/password", "ads");
    expect(logins.linkedById(read!.id)?.bots).toBe("all");
    await call("PUT", { id: "bitwarden:i-seo:google.com", bots: ["seo"] });
    expect(logins.linkedById(read!.id)?.bots).toEqual(["seo"]);
  });

  it("does not fill where a bot sharing the browser may not use the login", async () => {
    const { logins } = await connected();
    await call("PUT", { id: "bitwarden:i-seo:google.com", bots: ["mate-a"] }, { exists: () => true });
    await call("PUT", { id: "bitwarden:i-ads:google.com", bots: ["mate-a", "mate-b"] }, { exists: () => true });
    expect((await logins.candidates("mate-a", "accounts.google.com", PAGE)).map((login) => login.username)).toEqual(["ads@example.test"]);
  });

  it("closes every item nobody chose bots for when asked to, and keeps the choices across a restart", async () => {
    await call("PUT", { id: "bitwarden:i-ads:google.com", bots: ["ads"] });
    expect(await call("PUT", { unset: "none" })).toMatchObject({ status: 200, body: { unset: "none", error: null }, rows: [{ action: "bitwarden-access.default.update" }] });
    startBitwardenAccess(dataDir);
    expect([bitwardenBots("i-seo"), bitwardenBots("i-ads"), bitwardenBots("constructor")]).toEqual([[], ["ads"], []]);
    expect(await call("GET")).toMatchObject({ status: 200, body: { unset: "none", error: null } });
  });

  it("lets no bot use any item while the file is damaged, and refuses changes", async () => {
    const file = bitwardenAccessFile(dataDir);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "{ not json");
    startBitwardenAccess(dataDir);
    const { logins } = await connected();
    expect(await logins.candidates("seo", "accounts.google.com", PAGE)).toEqual([]);
    expect((await call("GET")).body.error).toContain("could not be read");
    expect((await call("PUT", { unset: "all" })).status).toBe(409);
    expect(readFileSync(file, "utf8")).toBe("{ not json");
  });

  it("refuses what is not a Bitwarden item or a bot, and drops a bot deleted since", async () => {
    expect((await call("PUT", { id: "1password:x:y", bots: "all" })).status).toBe(400);
    expect((await call("PUT", { id: "bitwarden:i-seo", bots: ["ghost"] })).status).toBe(400);
    expect((await call("PUT", { id: "bitwarden:i-seo", bots: "some" })).status).toBe(400);
    await call("PUT", { id: "bitwarden:i-seo", bots: ["seo", "ads"] });
    expect(await call("PUT", { id: "bitwarden:i-seo", bots: ["seo", "ads"] }, { exists: (id) => id === "seo" })).toMatchObject({ status: 200, body: { bots: ["seo"] } });
    expect([bitwardenItemId("bitwarden:abc:google.com"), bitwardenItemId("bitwarden-secrets:abc"), bitwardenItemId("bitwarden:")]).toEqual(["abc", null, null]);
  });
});

describe("a login a bot is asked for", () => {
  it("is prepared for filling when asked for by its name, with the bots chosen for it", async () => {
    const { logins } = await connected();
    await call("PUT", { id: "bitwarden:i-seo:google.com", bots: ["seo"] });
    const candidates = (host: string, url?: string) => logins.candidates("seo", host, url, "search console");
    const choice = await chooseLogin({ username: "search console", botId: "seo", submit: true, candidates, available: async () => [] }, PAGE);
    if (choice.kind !== "login") throw new Error("no login was chosen");
    const prepared = await prepareFillLogin(choice.login, { host: choice.pageHost, topUrl: PAGE, wantedUsername: choice.wantedUsername });
    expect(prepared).toMatchObject({ ok: true, login: { username: "seo@example.test", name: "Search Console", bots: ["seo"], botId: "seo" }, secrets: { password: "fake-pass-i-seo" } });
  });

  it("is found by username or by its Bitwarden name", async () => {
    const { logins } = await connected();
    expect((await fillAs(logins, "seo")).text).toBe('There are 2 saved logins for accounts.google.com: ads@example.test (named "Google Ads"), seo@example.test (named "Search Console"). Call fill_login again with the username or the name to use.');
    for (const asked of ["seo@example.test", "search console", "seo"]) expect((await fillAs(logins, "seo", asked)).text, asked).not.toMatch(/No saved login|There are 2/u);
  });

  it("is found when it was added in Bitwarden after the last read, asking Bitwarden at most once every five seconds", async () => {
    const { vault, logins } = await connected();
    items.push(google("i-new", "Analytics", "analytics@example.test"));
    clock += 6_000;
    expect((await fillAs(logins, "seo", "analytics@example.test")).text).not.toContain("No saved login");
    expect(logins.sitesFor("seo").map((login) => login.username)).toContain("analytics@example.test");
    items.push(google("i-later", "Later", "later@example.test"));
    expect((await fillAs(logins, "seo", "later@example.test")).text).toContain("No saved login");
    clock += 6_000;
    expect((await fillAs(logins, "seo", "later@example.test")).text).not.toContain("No saved login");
    expect(JSON.stringify(vault.items())).not.toContain("fake-pass");
  });
});
