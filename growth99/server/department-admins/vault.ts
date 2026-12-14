import { localBot } from "../organizations.ts";
// Growth99 customization: the Vault as a department admin sees and keeps it: the saved secrets and logins kept to their
// departments' bots. Security invariants: no value, password, username or 2FA key ever leaves here; nothing from a linked
// password manager (1Password, Bitwarden) is listed or changed; an entry given to every bot is left out, since it is an
// admin's for the whole server; and a department admin adds, changes or deletes only an entry kept to their own
// departments' bots alone, so another department's entry, or one shared with it, is never touched.
import { VAULT_SECRET_NAME_MAX } from "../../../shared/vault.ts";
import { loginPlace, normalizeLoginHost, type LoginBots, type LoginSummary } from "../../../shared/logins.ts";
import type { VaultSecret } from "../../../shared/vault.ts";
import { isJson, LOGIN_ERRORS, parseBots, parseLoginFields, parseTotpField } from "../../../server/routes/logins.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import { VAULT_ERRORS } from "../../../server/routes/vault.ts";
import { VAULT_VALUE_BODY_MAX_BYTES, VAULT_VALUE_MAX_BYTES } from "../../../server/vault/value-limits.ts";
import { TEAM_READER, type VaultStore } from "../../../server/vault-store.ts";
import type { AuditRow } from "../department-access/service.ts";
import { isAdmin, type DepartmentScope } from "./scope.ts";

export const DEPARTMENT_VAULT_PATH = "/api/growth99/department-vault";
const SECRETS = `${DEPARTMENT_VAULT_PATH}/secrets`;
const LOGINS = `${DEPARTMENT_VAULT_PATH}/logins`;
const ID = /^[\w-]{1,128}$/u;
const OWN_SOURCES = new Set(["card", "settings"]);

export const DEPARTMENT_VAULT_ERRORS = {
  notAdmin: "This is for department admins. Admins use the whole Vault.",
  bots: "Choose one or more bots in your departments.",
  notYours: "This item is also used by bots outside your departments, or by every bot. Ask an admin to change it.",
  mcpKey: "An MCP server uses this key. Ask an admin to change or delete it.",
  loginTaken: "A login with this username is already saved for that site for bots outside your departments. Ask an admin.",
} as const;

export interface DepartmentVaultDeps {
  scope: DepartmentScope;
  vault: Pick<VaultStore, "list" | "get" | "listSecrets" | "saveSecret" | "updateSecret" | "removeSecret" | "create" | "update" | "remove" | "serversUsingKey">;
  record(ctx: RouteContext, row: AuditRow): void;
}

export interface DepartmentVaultSecret {
  id: string;
  name: string;
  bots: string[];
  editable: boolean;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
}

export interface DepartmentVaultLogin {
  id: string;
  site: string;
  bots: string[];
  editable: boolean;
  hasTotp: boolean;
  createdAt: number;
  lastUsedAt?: number;
}

const ownBots = (bots: LoginBots, own: ReadonlySet<string>): string[] => (bots === "all" ? [] : bots.filter((id) => own.has(id)));
const keptTo = (bots: LoginBots, own: ReadonlySet<string>): boolean => bots !== "all" && bots.length > 0 && bots.every((id) => own.has(id));
const usedAt = (lastUsedAt: number | undefined) => (lastUsedAt ? { lastUsedAt } : {});

export function departmentVault(secrets: readonly VaultSecret[], logins: readonly LoginSummary[], own: ReadonlySet<string>): { secrets: DepartmentVaultSecret[]; logins: DepartmentVaultLogin[] } {
  return {
    secrets: secrets.flatMap((secret) => {
      const bots = OWN_SOURCES.has(secret.source) ? ownBots(secret.bots, own) : [];
      return bots.length ? [{ id: secret.id, name: secret.name, bots, editable: keptTo(secret.bots, own), createdAt: secret.createdAt, updatedAt: secret.updatedAt, ...usedAt(secret.lastUsedAt) }] : [];
    }),
    logins: logins.flatMap((login) => {
      const bots = OWN_SOURCES.has(login.source) ? ownBots(login.bots, own) : [];
      return bots.length ? [{ id: login.id, site: login.site, bots, editable: keptTo(login.bots, own), hasTotp: login.hasTotp, createdAt: login.createdAt, ...usedAt(login.lastUsedAt) }] : [];
    }),
  };
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function parseName(raw: unknown): Parsed<string | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  const name = typeof raw === "string" ? [...raw].map((ch) => (ch.charCodeAt(0) < 0x20 || ch === "\u007f" ? " " : ch)).join("").trim() : "";
  return name && name.length <= VAULT_SECRET_NAME_MAX ? { ok: true, value: name } : { ok: false, error: VAULT_ERRORS.name };
}

function parseValue(raw: unknown): Parsed<string | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  const value = typeof raw === "string" ? raw.trim() : "";
  return value && Buffer.byteLength(value) <= VAULT_VALUE_MAX_BYTES ? { ok: true, value } : { ok: false, error: VAULT_ERRORS.value };
}

/** Bots in the caller's departments only, never every bot; absent leaves them unless `required`. */
function parseOwnBots(raw: unknown, own: ReadonlySet<string>, required: boolean): Parsed<string[] | undefined> {
  if (raw === undefined && !required) return { ok: true, value: undefined };
  const bots = parseBots(raw, (id) => own.has(id));
  if (!bots.ok || bots.value === undefined || bots.value === "all" || bots.value.length === 0) return { ok: false, error: DEPARTMENT_VAULT_ERRORS.bots };
  return { ok: true, value: bots.value };
}

export function createDepartmentVaultRoutes(deps: DepartmentVaultDeps): RouteHandler {
  return async (ctx) => {
    const { req, path, method, res, json, auth } = ctx;
    if (path !== DEPARTMENT_VAULT_PATH && !path.startsWith(`${DEPARTMENT_VAULT_PATH}/`)) return PASS;
    res.setHeader("cache-control", "no-store");
    const departments = deps.scope.departmentsOf(auth);
    if (isAdmin(auth) || !departments.length) return json(res, 403, { error: DEPARTMENT_VAULT_ERRORS.notAdmin });
    const own = new Set([...deps.scope.botIds(departments)].filter(localBot));
    const listing = () => ({ departments, bots: [...own], ...departmentVault(deps.vault.listSecrets(TEAM_READER), deps.vault.list(), own) });
    if (path === DEPARTMENT_VAULT_PATH) return method === "GET" ? json(res, 200, listing()) : json(res, 405, { error: "use GET" });
    // JSON only, so a form posted from another page cannot add or change one.
    if (method !== "DELETE" && !isJson(req)) return json(res, 415, { error: "content-type must be application/json" });
    const done = (status: number, action: string, target: AuditRow["target"], after?: Record<string, unknown>) => {
      deps.record(ctx, { action, target, ...(after ? { after } : {}) });
      return json(res, status, listing());
    };
    if (path === SECRETS || path.startsWith(`${SECRETS}/`)) return secretRoute(deps, ctx, own, done);
    if (path === LOGINS || path.startsWith(`${LOGINS}/`)) return loginRoute(deps, ctx, own, done);
    return json(res, 404, { error: "not found" });
  };
}

type Done = (status: number, action: string, target: AuditRow["target"], after?: Record<string, unknown>) => void;

async function secretRoute(deps: DepartmentVaultDeps, { req, path, method, res, json, readBody }: RouteContext, own: ReadonlySet<string>, done: Done) {
  if (path === SECRETS) {
    if (method !== "POST") return json(res, 405, { error: "use POST" });
    const body = await readBody(req, VAULT_VALUE_BODY_MAX_BYTES);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(res, 400, { error: "send the secret as a JSON object" });
    const name = parseName(body.name);
    if (!name.ok || name.value === undefined) return json(res, 400, { error: VAULT_ERRORS.name });
    const value = parseValue(body.value);
    if (!value.ok || value.value === undefined) return json(res, 400, { error: VAULT_ERRORS.value });
    const bots = parseOwnBots(body.bots, own, true);
    if (!bots.ok) return json(res, 400, { error: bots.error });
    const saved = deps.vault.saveSecret({ name: name.value, value: value.value, bots: bots.value!, source: "settings" });
    return done(201, "department-vault.secret.create", { kind: "vault-secret", id: saved.id, name: saved.name }, { bots: saved.bots });
  }
  const id = path.slice(`${SECRETS}/`.length);
  const current = ID.test(id) ? deps.vault.listSecrets(TEAM_READER).find((secret) => secret.id === id && OWN_SOURCES.has(secret.source)) : undefined;
  if (!current || !ownBots(current.bots, own).length) return json(res, 404, { error: "no such secret" });
  if (!keptTo(current.bots, own)) return json(res, 403, { error: DEPARTMENT_VAULT_ERRORS.notYours });
  if (deps.vault.serversUsingKey(id).length) return json(res, 409, { error: DEPARTMENT_VAULT_ERRORS.mcpKey });
  const target = { kind: "vault-secret", id, name: current.name };
  if (method === "DELETE") {
    if (!deps.vault.removeSecret(id)) return json(res, 404, { error: "no such secret" });
    return done(200, "department-vault.secret.delete", target);
  }
  if (method !== "PATCH") return json(res, 405, { error: "use PATCH or DELETE" });
  const body = await readBody(req, VAULT_VALUE_BODY_MAX_BYTES);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(res, 400, { error: "send the change as a JSON object" });
  const name = parseName(body.name);
  if (!name.ok) return json(res, 400, { error: name.error });
  const value = parseValue(body.value);
  if (!value.ok) return json(res, 400, { error: value.error });
  const bots = parseOwnBots(body.bots, own, false);
  if (!bots.ok) return json(res, 400, { error: bots.error });
  const changed = deps.vault.updateSecret(id, {
    ...(name.value === undefined ? {} : { name: name.value }),
    ...(value.value === undefined ? {} : { value: value.value }),
    ...(bots.value === undefined ? {} : { bots: bots.value }),
  });
  if (!changed) return json(res, 404, { error: "no such secret" });
  return done(200, "department-vault.secret.update", target, { name: changed.name, bots: changed.bots, valueReplaced: value.value !== undefined });
}

async function loginRoute(deps: DepartmentVaultDeps, { req, path, method, res, json, readBody }: RouteContext, own: ReadonlySet<string>, done: Done) {
  if (path === LOGINS) {
    if (method !== "POST") return json(res, 405, { error: "use POST" });
    const body = await readBody(req, 16_384);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(res, 400, { error: "send the login as a JSON object" });
    const host = normalizeLoginHost(body.site);
    if (!host) return json(res, 400, { error: LOGIN_ERRORS.site });
    const fields = parseLoginFields(body, { passwordRequired: true });
    if (!fields.ok) return json(res, 400, { error: fields.error });
    const totp = parseTotpField(body.totp);
    if (!totp.ok) return json(res, 400, { error: totp.error });
    const bots = parseOwnBots(body.bots, own, true);
    if (!bots.ok) return json(res, 400, { error: bots.error });
    const place = loginPlace(host, [], false);
    const username = fields.value.username ?? "";
    // Saving an account the Vault already has replaces its password and widens its bots, so it must be this department's alone.
    const same = deps.vault.list().filter((login) => {
      const stored = deps.vault.get(login.id);
      return stored?.username.toLowerCase() === username.toLowerCase() && (stored.site === place.site || stored.hosts.some((one) => place.hosts.includes(one)));
    });
    if (same.some((login) => !keptTo(login.bots, own))) return json(res, 409, { error: DEPARTMENT_VAULT_ERRORS.loginTaken });
    const saved = deps.vault.create({ ...place, username, password: fields.value.password!, totp: totp.value ?? null, source: "settings", bots: bots.value! });
    return done(201, "department-vault.login.create", { kind: "login", id: saved.id, name: saved.site }, { bots: saved.bots, totp: Boolean(totp.value) });
  }
  const id = path.slice(`${LOGINS}/`.length);
  const current = ID.test(id) ? deps.vault.list().find((login) => login.id === id && OWN_SOURCES.has(login.source)) : undefined;
  if (!current || !ownBots(current.bots, own).length) return json(res, 404, { error: "no such login" });
  if (!keptTo(current.bots, own)) return json(res, 403, { error: DEPARTMENT_VAULT_ERRORS.notYours });
  const target = { kind: "login", id, name: current.site };
  if (method === "DELETE") {
    if (!deps.vault.remove(id)) return json(res, 404, { error: "no such login" });
    return done(200, "department-vault.login.delete", target);
  }
  if (method !== "PATCH") return json(res, 405, { error: "use PATCH or DELETE" });
  const body = await readBody(req, 16_384);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(res, 400, { error: "send the change as a JSON object" });
  const fields = parseLoginFields(body, { passwordRequired: false });
  if (!fields.ok) return json(res, 400, { error: fields.error });
  const totp = parseTotpField(body.totp);
  if (!totp.ok) return json(res, 400, { error: totp.error });
  const bots = parseOwnBots(body.bots, own, false);
  if (!bots.ok) return json(res, 400, { error: bots.error });
  const site = body.site === undefined ? undefined : normalizeLoginHost(body.site);
  if (site === null) return json(res, 400, { error: LOGIN_ERRORS.site });
  const changed = deps.vault.update(id, {
    ...(site === undefined ? {} : { site }),
    ...fields.value,
    ...(totp.value === undefined ? {} : { totp: totp.value }),
    ...(bots.value === undefined ? {} : { bots: bots.value }),
  });
  if (changed === "taken") return json(res, 409, { error: LOGIN_ERRORS.taken });
  if (!changed) return json(res, 404, { error: "no such login" });
  return done(200, "department-vault.login.update", target, {
    site: changed.site, bots: changed.bots, passwordReplaced: fields.value.password !== undefined, usernameChanged: fields.value.username !== undefined,
    ...(totp.value === undefined ? {} : { totp: totp.value !== null }),
  });
}
