// Growth99 customization: which bots may use each Bitwarden item. Upstream gives every Bitwarden item to every bot; here
// an admin keeps one to chosen bots, and upstream's own checks (filling a login, naming or reading a secret) apply it.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "../../../server/atomic.ts";
import { PASS, type RouteContext, type RouteHandler } from "../../../server/routes/pass.ts";
import type { LoginBots } from "../../../shared/logins.ts";
import type { AuditRow } from "../department-access/service.ts";

export const BITWARDEN_ACCESS_PATH = "/api/growth99/bitwarden/access";
const MAX_BOTS = 500;
const MAX_ITEMS = 5_000;

const bots = z.union([z.literal("all"), z.array(z.string().min(1).max(128)).max(MAX_BOTS)]);
const stored = z.object({
  version: z.literal(1),
  /** Who may use an item nobody chose bots for. */
  unset: z.enum(["all", "none"]),
  items: z.record(z.string().min(1).max(128), bots),
}).strict();
type Policy = z.infer<typeof stored>;

const DEFAULT: Policy = { version: 1, unset: "all", items: {} };
const DAMAGED = "The saved Bitwarden access choices could not be read, so no bot can use a Bitwarden item. Fix or remove growth99/bitwarden-access.json in the server's data folder, then restart.";

let file: string | null = null;
/** Null while the file is damaged. */
let policy: Policy | null = DEFAULT;

export function bitwardenAccessFile(dataDir: string): string {
  return join(dataDir, "growth99", "bitwarden-access.json");
}

/** Security: a damaged file closes every item; only a missing one is upstream's "every bot". */
export function startBitwardenAccess(dataDir: string): void {
  file = bitwardenAccessFile(dataDir);
  policy = DEFAULT;
  if (!existsSync(file)) return;
  try { policy = stored.parse(JSON.parse(readFileSync(file, "utf8"))); }
  catch { policy = null; }
}

export function bitwardenBots(itemId: string): LoginBots {
  if (!policy) return [];
  const chosen = Object.hasOwn(policy.items, itemId) ? policy.items[itemId] : undefined;
  if (chosen !== undefined) return chosen === "all" ? "all" : [...chosen];
  return policy.unset === "all" ? "all" : [];
}

function save(next: Policy): void {
  if (!file) throw new Error("Bitwarden access is not started");
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileAtomic(file, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
  policy = next;
}

/** A Vault row's Bitwarden item: `bitwarden:<item id>`, with the site after it for a login. */
export function bitwardenItemId(rowId: unknown): string | null {
  return typeof rowId === "string" ? /^bitwarden:([\w-]{1,128})(?::|$)/u.exec(rowId)?.[1] ?? null : null;
}

/** A secret read earlier, with the bots its Bitwarden item has now. */
export function withBotsNow<T extends { secret: { id: string; bots: LoginBots } }>(use: T | undefined): T | undefined {
  const item = use ? bitwardenItemId(use.secret.id) : null;
  return use && item ? { ...use, secret: { ...use.secret, bots: bitwardenBots(item) } } : use;
}

export interface BitwardenAccessDeps {
  botExists(id: string): boolean;
  record(ctx: RouteContext, row: AuditRow): void;
}

export function createBitwardenAccessRoutes(deps: BitwardenAccessDeps): RouteHandler {
  return async (ctx) => {
    const { req, res, path, method, json } = ctx;
    if (path !== BITWARDEN_ACCESS_PATH) return PASS;
    res.setHeader("cache-control", "no-store");
    const answer = () => json(res, 200, { unset: policy?.unset ?? "none", error: policy ? null : DAMAGED });
    if (method === "GET") return answer();
    if (method !== "PUT") return json(res, 405, { error: "use GET or PUT" });
    if (String(req.headers["content-type"] ?? "").split(";", 1)[0]!.trim().toLowerCase() !== "application/json") return json(res, 415, { error: "content-type must be application/json" });
    const body: unknown = await ctx.readBody(req, 65_536);
    if (!policy) return json(res, 409, { error: DAMAGED });
    const sent = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
    if (sent.unset !== undefined) {
      if (sent.unset !== "all" && sent.unset !== "none") return json(res, 400, { error: "unset must be all or none" });
      const before = policy.unset;
      if (before === sent.unset) return answer();
      save({ ...policy, unset: sent.unset });
      deps.record(ctx, { action: "bitwarden-access.default.update", target: { kind: "bitwarden" }, before: { unset: before }, after: { unset: sent.unset } });
      return answer();
    }
    const item = bitwardenItemId(sent.id);
    if (!item) return json(res, 400, { error: "name a Bitwarden item from the Vault" });
    const asked = bots.safeParse(sent.bots);
    if (!asked.success) return json(res, 400, { error: "Choose every bot, or bots that exist." });
    const before = bitwardenBots(item);
    // A bot deleted since the item was given to it comes back with the list and is dropped; any other unknown id is refused.
    const known = asked.data === "all" ? "all" as const : [...new Set(asked.data)].filter((id) => deps.botExists(id) || !(before !== "all" && before.includes(id)));
    if (known !== "all" && !known.every((id) => deps.botExists(id))) return json(res, 400, { error: "Choose every bot, or bots that exist." });
    if (!Object.hasOwn(policy.items, item) && Object.keys(policy.items).length >= MAX_ITEMS) return json(res, 409, { error: "Too many Bitwarden items have bots of their own." });
    save({ ...policy, items: { ...policy.items, [item]: known } });
    deps.record(ctx, { action: "bitwarden-access.item.update", target: { kind: "bitwarden-item", id: item }, before: { bots: before }, after: { bots: known } });
    return json(res, 200, { id: sent.id, bots: known });
  };
}
