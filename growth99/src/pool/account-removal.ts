// Growth99 customization: an added account that bots use can still be removed when another signed-in account of the
// same provider can take them; the server moves them first (growth99/server/accounts/move-off-account.ts).
import type { InstanceInfo } from "@/state/store";

const ADDED = /^(?:claude|chatgpt|antigravity)-/;

type Account = Pick<InstanceInfo, "instanceId" | "driverKind"> & { snapshot: { authenticated?: boolean } };

/** How many bots stop this account's removal: none when another account of its provider takes them. */
export function botsBlockingRemoval(usedBy: number, instance: Account, instances: readonly Account[]): number {
  if (!usedBy || !ADDED.test(instance.instanceId)) return usedBy;
  const takes = instances.some((other) => other.instanceId !== instance.instanceId && other.driverKind === instance.driverKind && other.snapshot.authenticated === true);
  return takes ? 0 : usedBy;
}
