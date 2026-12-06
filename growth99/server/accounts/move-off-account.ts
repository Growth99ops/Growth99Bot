// Growth99 customization: removing or hiding an AI account that bots still use. Upstream refuses ("Choose another
// account for the bots and default model using this account before removing it"). With another signed-in account of the
// same provider, an admin's removal, or an admin's Hide sent with `?moveBots=1`, first moves every bot, thread, backup
// and the new-bot default onto that account, keeping each one's model, and upstream's own removal or Hide then runs.
import type { ModelSelection } from "../../../server/contracts.ts";
import { PASS, type RouteHandler } from "../../../server/routes/pass.ts";

/** Added accounts only: upstream refuses to remove the built-in ones, and their bots must not move for nothing. */
const REMOVE = /^\/api\/instances\/((?:claude|chatgpt|antigravity)-[\w.-]+)$/;
/** Hiding: added accounts, and the built-in Claude and Antigravity accounts upstream will not delete. */
const HIDE = /^\/api\/instances\/((?:claude|chatgpt|antigravity)-[\w.-]+|claude|antigravity)$/;

function movedAccount(ctx: { method: string; path: string; url: URL }): string | null {
  if (ctx.method === "DELETE") return REMOVE.exec(ctx.path)?.[1] ?? null;
  if (ctx.method === "PATCH" && ctx.url.searchParams.get("moveBots") === "1") return HIDE.exec(ctx.path)?.[1] ?? null;
  return null;
}

export interface AccountMoveStore {
  readonly bots: readonly { id: string; modelSelection: ModelSelection; fallback?: readonly ModelSelection[] }[];
  renameInstances(ids: ReadonlyMap<string, string>): number;
  patchBot(id: string, patch: { fallback: ModelSelection[] | undefined }): unknown;
}

export interface AccountMoveDeps {
  store: AccountMoveStore;
  accounts(): readonly { instanceId: string; driverKind: string }[];
  signedIn(instanceId: string): boolean;
  defaultModel(): ModelSelection | undefined;
  saveDefaultModel(selection: ModelSelection): void;
  log(line: string): void;
}

/** Another signed-in account of the same provider, in Settings' order, or null. */
export function replacementAccount(from: string, accounts: AccountMoveDeps["accounts"], signedIn: AccountMoveDeps["signedIn"]): string | null {
  const all = accounts();
  const driver = all.find((account) => account.instanceId === from)?.driverKind;
  if (!driver) return null;
  return all.find((account) => account.instanceId !== from && account.driverKind === driver && signedIn(account.instanceId))?.instanceId ?? null;
}

export function moveOffAccount(from: string, to: string, deps: Pick<AccountMoveDeps, "store" | "defaultModel" | "saveDefaultModel">): void {
  deps.store.renameInstances(new Map([[from, to]]));
  for (const bot of deps.store.bots) {
    if (!bot.fallback?.some((candidate) => candidate.instanceId === from)) continue;
    const seen = new Set<string>();
    const next = bot.fallback
      .map((candidate) => candidate.instanceId === from ? { ...candidate, instanceId: to } : candidate)
      .filter((candidate) => {
        const key = JSON.stringify(candidate);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    deps.store.patchBot(bot.id, { fallback: next.length ? next : undefined });
  }
  const selection = deps.defaultModel();
  if (selection?.instanceId === from) deps.saveDefaultModel({ ...selection, instanceId: to });
}

export function createMoveOffAccountGate(deps: AccountMoveDeps): RouteHandler {
  return async (ctx) => {
    const from = movedAccount(ctx);
    if (!from) return PASS;
    if (ctx.auth.kind === "session" && !ctx.auth.scopes.includes("admin")) return PASS;
    const to = replacementAccount(from, deps.accounts, deps.signedIn);
    if (to) {
      moveOffAccount(from, to, deps);
      deps.log(`[growth99] bots on ${from} moved to ${to} before it was ${ctx.method === "DELETE" ? "removed" : "hidden"}`);
    }
    return PASS;
  };
}
