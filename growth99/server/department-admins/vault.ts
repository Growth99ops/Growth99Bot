// Growth99 customization: the Vault as a department admin sees it: the saved secrets and logins kept to their
// departments' bots, by name only. Security invariant: no value, password, username or 2FA key ever leaves here, nothing
// from a linked password manager (1Password, Bitwarden) is listed, and an entry given to every bot is left out, since it
// is an admin's for the whole server.
import type { LoginSummary } from "../../../shared/logins.ts";
import type { VaultSecret } from "../../../shared/vault.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";
import { isAdmin, type DepartmentScope } from "./scope.ts";

export const DEPARTMENT_VAULT_PATH = "/api/growth99/department-vault";
const OWN_SOURCES = new Set(["card", "settings"]);

export interface DepartmentVaultDeps {
  scope: DepartmentScope;
  vault: {
    list(): LoginSummary[];
    listSecrets(reader: { person: string | null; team: boolean }): VaultSecret[];
  };
}

export interface DepartmentVaultSecret {
  id: string;
  name: string;
  bots: string[];
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
}

export interface DepartmentVaultLogin {
  id: string;
  site: string;
  bots: string[];
  hasTotp: boolean;
  createdAt: number;
  lastUsedAt?: number;
}

const ownBots = (bots: "all" | string[], own: ReadonlySet<string>): string[] => (bots === "all" ? [] : bots.filter((id) => own.has(id)));

export function departmentVault(secrets: readonly VaultSecret[], logins: readonly LoginSummary[], own: ReadonlySet<string>): { secrets: DepartmentVaultSecret[]; logins: DepartmentVaultLogin[] } {
  return {
    secrets: secrets.flatMap((secret) => {
      const bots = OWN_SOURCES.has(secret.source) ? ownBots(secret.bots, own) : [];
      return bots.length ? [{ id: secret.id, name: secret.name, bots, createdAt: secret.createdAt, updatedAt: secret.updatedAt, ...(secret.lastUsedAt ? { lastUsedAt: secret.lastUsedAt } : {}) }] : [];
    }),
    logins: logins.flatMap((login) => {
      const bots = OWN_SOURCES.has(login.source) ? ownBots(login.bots, own) : [];
      return bots.length ? [{ id: login.id, site: login.site, bots, hasTotp: login.hasTotp, createdAt: login.createdAt, ...(login.lastUsedAt ? { lastUsedAt: login.lastUsedAt } : {}) }] : [];
    }),
  };
}

export function createDepartmentVaultRoutes(deps: DepartmentVaultDeps): RouteHandler {
  return async ({ path, method, res, json, auth }) => {
    if (path !== DEPARTMENT_VAULT_PATH) return PASS;
    if (method !== "GET") return json(res, 405, { error: "use GET" });
    const departments = deps.scope.departmentsOf(auth);
    if (isAdmin(auth) || !departments.length) return json(res, 403, { error: "This list is for department admins. Admins see the whole Vault." });
    const own = deps.scope.botIds(departments);
    res.setHeader("cache-control", "no-store");
    return json(res, 200, { departments, ...departmentVault(deps.vault.listSecrets({ person: null, team: true }), deps.vault.list(), own) });
  };
}
