// Growth99 customization: Settings → Vault for a member of a self-hosted server: their own secrets, which they add,
// change and delete. Security invariants: no answer ever carries a value; every read and write is limited to the
// session's own entries (an id that is anyone else's, or the server's, answers as missing); a secret may be kept only to
// bots this member sees.
import { VAULT_SECRET_NAME_MAX, type VaultSecret } from "../../../shared/vault.ts";
import type { LoginBots } from "../../../shared/logins.ts";
import type { RequestAuth } from "../../../server/request-auth.ts";
import { isJson, parseBots } from "../../../server/routes/logins.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { VAULT_ERRORS } from "../../../server/routes/vault.ts";
import { VAULT_VALUE_BODY_MAX_BYTES, VAULT_VALUE_MAX_BYTES } from "../../../server/vault/value-limits.ts";
import type { NewSecret, SecretPatch, StoredSecret } from "../../../server/vault-store.ts";
import { memberVaultPerson, NO_ADDRESS_REASON } from "./person.ts";

export const MY_VAULT_PATH = "/api/growth99/my-vault";
const SECRETS = `${MY_VAULT_PATH}/secrets`;
const ID = /^[\w-]{1,128}$/u;
export const ADMIN_REASON = "Admins keep secrets in the Vault for the whole server.";

export interface MemberVaultDeps {
  vault: {
    listSecrets(reader: { person: string | null; team: boolean }): VaultSecret[];
    secret(id: string): StoredSecret | null;
    saveSecret(input: NewSecret): VaultSecret;
    updateSecret(id: string, patch: SecretPatch): VaultSecret | null;
    removeSecret(id: string): boolean;
  };
  botVisible(auth: RequestAuth, botId: string): boolean;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function parseName(raw: unknown, required: boolean): Parsed<string | undefined> {
  if (raw === undefined && !required) return { ok: true, value: undefined };
  const name = typeof raw === "string" ? [...raw].map((ch) => (ch.charCodeAt(0) < 0x20 || ch === "\u007f" ? " " : ch)).join("").trim() : "";
  return name && name.length <= VAULT_SECRET_NAME_MAX ? { ok: true, value: name } : { ok: false, error: VAULT_ERRORS.name };
}

function parseValue(raw: unknown, required: boolean): Parsed<string | undefined> {
  if ((raw === undefined || raw === "") && !required) return { ok: true, value: undefined };
  const value = typeof raw === "string" ? raw.trim() : "";
  return value && Buffer.byteLength(value) <= VAULT_VALUE_MAX_BYTES ? { ok: true, value } : { ok: false, error: VAULT_ERRORS.value };
}

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {});
const failure = (error: unknown) => (error instanceof Error && error.message ? error.message : "The secret could not be saved.");

export function createMemberVaultRoutes(deps: MemberVaultDeps): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== MY_VAULT_PATH && !path.startsWith(`${MY_VAULT_PATH}/`)) return PASS;
    res.setHeader("cache-control", "no-store");
    const person = memberVaultPerson(auth);
    const reason = auth.scopes.includes("admin") ? ADMIN_REASON : NO_ADDRESS_REASON;
    if (path === MY_VAULT_PATH) {
      if (method !== "GET") return json(res, 405, { error: "use GET" });
      if (!person) return json(res, 200, { available: false, reason, secrets: [] });
      return json(res, 200, { available: true, secrets: deps.vault.listSecrets({ person, team: false }) });
    }
    if (path !== SECRETS && !path.startsWith(`${SECRETS}/`)) return json(res, 404, { error: "not found" });
    if (!person) {
      req.resume();
      return json(res, 403, { error: reason });
    }
    if (method !== "DELETE" && !isJson(req)) return json(res, 415, { error: "content-type must be application/json" });
    const bots = (raw: unknown): Parsed<LoginBots | undefined> => parseBots(raw, (id) => deps.botVisible(auth, id));
    if (path === SECRETS) {
      if (method !== "POST") return json(res, 405, { error: "use POST" });
      const body = record(await readBody(req, VAULT_VALUE_BODY_MAX_BYTES));
      const name = parseName(body.name, true);
      if (!name.ok) return json(res, 400, { error: name.error });
      const value = parseValue(body.value, true);
      if (!value.ok) return json(res, 400, { error: value.error });
      const who = bots(body.bots ?? "all");
      if (!who.ok) return json(res, 400, { error: who.error });
      try {
        return json(res, 201, { secret: deps.vault.saveSecret({ name: name.value!, value: value.value!, bots: who.value ?? "all", source: "settings", person }) });
      } catch (error) {
        return json(res, 400, { error: failure(error) });
      }
    }
    const id = path.slice(`${SECRETS}/`.length);
    if (!ID.test(id) || deps.vault.secret(id)?.person !== person) {
      req.resume();
      return json(res, 404, { error: "no such secret" });
    }
    if (method === "DELETE") return deps.vault.removeSecret(id) ? json(res, 200, { ok: true }) : json(res, 404, { error: "no such secret" });
    if (method !== "PATCH") return json(res, 405, { error: "use PATCH or DELETE" });
    const body = record(await readBody(req, VAULT_VALUE_BODY_MAX_BYTES));
    const name = parseName(body.name, false);
    if (!name.ok) return json(res, 400, { error: name.error });
    const value = parseValue(body.value, false);
    if (!value.ok) return json(res, 400, { error: value.error });
    const who = bots(body.bots);
    if (!who.ok) return json(res, 400, { error: who.error });
    try {
      const secret = deps.vault.updateSecret(id, {
        ...(name.value === undefined ? {} : { name: name.value }),
        ...(value.value === undefined ? {} : { value: value.value }),
        ...(who.value === undefined ? {} : { bots: who.value }),
      });
      return secret ? json(res, 200, { secret }) : json(res, 404, { error: "no such secret" });
    } catch (error) {
      return json(res, 400, { error: failure(error) });
    }
  };
}
