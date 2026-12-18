// Growth99 customization: which organizations may use each saved Vault login or secret. Upstream gives an item to every
// bot or to chosen bots; an organization's bots may use an item only when the item is kept to every organization or to
// theirs. Upstream's own checks apply it through `loginUsableBy`.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { baseBotId } from "../../../server/audience.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import { installVaultScope } from "../../shared/vault-scope.ts";
import type { AuditRow } from "../department-access/service.ts";

export const VAULT_ORGANIZATIONS_PATH = "/api/growth99/vault-organizations";
const MAX_ITEMS = 5_000;
const MAX_ORGANIZATIONS = 200;

const organizations = z.array(z.string().min(1).max(64)).min(1).max(MAX_ORGANIZATIONS);
const stored = z.object({
  version: z.literal(1),
  items: z.record(z.string().min(1).max(128), organizations),
}).strict();
type Policy = z.infer<typeof stored>;

const DEFAULT: Policy = { version: 1, items: {} };
export const VAULT_ORGANIZATIONS_DAMAGED = "The saved organization choices for Vault items could not be read, so no bot can use a saved login or secret. Fix or remove growth99/vault-organizations.json in the server's data folder, then restart.";

export interface VaultOrganizationsDeps {
  dataDir: string;
  /** The organization a bot belongs to. */
  organizationOf(botId: string): string;
  /** Every organization, in the order the app lists them. */
  organizations(): ReadonlyArray<{ id: string; name: string }>;
  /** A saved login or a server secret (not a member's own) with this id. */
  itemExists(id: string): boolean;
  record(ctx: RouteContext, row: AuditRow): void;
}

/** Security: a damaged file closes every saved item to every bot; only a missing file is "every organization". */
export function startVaultOrganizations(deps: VaultOrganizationsDeps): { routes: RouteHandler; close(): void } {
  const file = join(deps.dataDir, "growth99", "vault-organizations.json");
  let policy: Policy | null = DEFAULT;
  if (existsSync(file)) {
    try { policy = stored.parse(JSON.parse(readFileSync(file, "utf8"))); }
    catch { policy = null; }
  }

  const keptTo = (id: string): readonly string[] | null => {
    if (!policy) return [];
    return Object.hasOwn(policy.items, id) ? policy.items[id]! : null;
  };
  installVaultScope((id, botIds) => {
    const kept = keptTo(id);
    return kept === null || botIds.every((bot) => kept.includes(deps.organizationOf(baseBotId(bot))));
  });

  const save = (next: Policy) => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileAtomic(file, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
    policy = next;
  };

  const routes: RouteHandler = async (ctx) => {
    const { req, res, path, method, json } = ctx;
    if (path !== VAULT_ORGANIZATIONS_PATH) return PASS;
    res.setHeader("cache-control", "no-store");
    const known = deps.organizations();
    const answer = () => json(res, 200, {
      organizations: known.map(({ id, name }) => ({ id, name })),
      items: policy ? Object.fromEntries(Object.entries(policy.items).filter(([id]) => deps.itemExists(id))) : {},
      error: policy ? null : VAULT_ORGANIZATIONS_DAMAGED,
    });
    if (method === "GET") return answer();
    if (method !== "PUT") return json(res, 405, { error: "use GET or PUT" });
    if (String(req.headers["content-type"] ?? "").split(";", 1)[0]!.trim().toLowerCase() !== "application/json") return json(res, 415, { error: "content-type must be application/json" });
    const body: unknown = await ctx.readBody(req, 65_536);
    if (!policy) return json(res, 409, { error: VAULT_ORGANIZATIONS_DAMAGED });
    const sent = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
    const id = typeof sent.id === "string" ? sent.id : "";
    if (!id || !deps.itemExists(id)) return json(res, 400, { error: "Name a saved login or secret from the Vault." });
    const before = keptTo(id);
    let after: string[] | null = null;
    if (sent.organizations !== null) {
      const asked = organizations.safeParse(sent.organizations);
      const ids = new Set(known.map((org) => org.id));
      if (!asked.success || !asked.data.every((org) => ids.has(org))) return json(res, 400, { error: "Choose every organization, or at least one that exists." });
      after = known.map((org) => org.id).filter((org) => asked.data.includes(org));
      if (after.length === known.length) after = null;
    }
    if (after !== null && !Object.hasOwn(policy.items, id) && Object.keys(policy.items).length >= MAX_ITEMS) {
      return json(res, 409, { error: "Too many Vault items are kept to chosen organizations." });
    }
    const { [id]: _dropped, ...others } = policy.items;
    save({ ...policy, items: after === null ? others : { ...others, [id]: after } });
    deps.record(ctx, { action: "vault-organizations.update", target: { kind: "vault-item", id }, before: { organizations: before ?? "all" }, after: { organizations: after ?? "all" } });
    return answer();
  };

  return { routes, close: () => installVaultScope(null) };
}
