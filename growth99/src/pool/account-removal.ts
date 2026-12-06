// Growth99 customization: getting rid of an AI account in Settings → AI. An account that bots use can still be removed
// or hidden when another signed-in account of the same provider can take them; the server moves them first. A built-in
// Claude or Antigravity account that upstream will not delete can be hidden once it is not signed in, with upstream's own
// Hide (Unhide is under More providers). ChatGPT's built-in rows keep upstream's Hide and its rules.
import type { InstanceInfo } from "@/state/store";

const MOVES_BOTS = /^(?:(?:claude|chatgpt|antigravity)-|(?:claude|antigravity)$)/;

/** The query that asks the server to move the account's bots to another signed-in account before hiding it. */
export const MOVE_BOTS_QUERY = "moveBots=1";

const HIDE_LABEL = "Hide this account";
const HIDE_HINT = "Leaves this account out of Settings and every model list. Its bots move to another signed-in account first. Unhide it under More providers.";

type Account = Pick<InstanceInfo, "instanceId" | "driverKind"> & { snapshot: { authenticated?: boolean; state?: string } };

export const signedIn = (account: Account): boolean => account.snapshot.authenticated === true && account.snapshot.state !== "unavailable";

/** How many bots stop this account's removal or hiding: none when another signed-in account of its provider takes them. */
export function botsBlockingRemoval(usedBy: number, instance: Account, instances: readonly Account[]): number {
  if (!usedBy || !MOVES_BOTS.test(instance.instanceId)) return usedBy;
  const takes = instances.some((other) => other.instanceId !== instance.instanceId && other.driverKind === instance.driverKind && signedIn(other));
  return takes ? 0 : usedBy;
}

/** Upstream hides ChatGPT's built-in rows; a Claude or Antigravity account that cannot be removed hides while signed out. */
export function hidesAccount(group: string, instance: Account, upstreamHide: boolean, removable: boolean): boolean {
  return upstreamHide || (!removable && group !== "chatgpt" && !signedIn(instance));
}

/** An account's own route, asking the server to move its bots first when a Claude or Antigravity account is hidden. */
export function accountRoute(path: string, action: "signOut" | "remove" | "hide", group: string): string {
  return action === "hide" && group !== "chatgpt" ? `${path}?${MOVE_BOTS_QUERY}` : path;
}

/** The Hide row's words: upstream's own on ChatGPT's rows, plainer ones on the accounts Growth99 hides. */
export function hideWords(group: string, upstream: { label: string; hint: string }): { label: string; hint: string } {
  return group === "chatgpt" ? upstream : { label: HIDE_LABEL, hint: HIDE_HINT };
}
