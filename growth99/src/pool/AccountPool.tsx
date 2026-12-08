// Growth99 customization: pool a provider's accounts (Settings → AI, on the provider's accounts card), and show the pool
// in the chat's model menu. The server does the switching (growth99/server/account-pool/pool.ts); this is the switch and
// the line that says which account is in use.
import { useMemo, useState } from "react";

import type { InstanceInfo } from "@/state/store";
import { Switch } from "@/components/SettingsPrimitives";
import { useStoreSelector } from "@/state/store-select";
import { api } from "@/state/api";
import { engineDisplayName } from "@/lib/engine-name";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { otherSignInOfSameSubscription } from "../../../shared/limit-backup";
import { ownPick, POOL_PATH, poolOn, serverPinned, setAccountPool, setOwnPick, useAccountPool, type PoolSettings } from "./pool-settings";
import { planProviderLabel } from "./provider-label";

export function accountLabel(instance: Pick<InstanceInfo, "instanceId" | "displayName" | "snapshot">): string {
  return instance.snapshot.account?.email?.trim() || engineDisplayName(instance);
}

/** The "Pool accounts" switch on a provider's accounts card. */
export function PoolAccountsSwitch({ accounts }: { accounts: readonly InstanceInfo[] }) {
  const settings = useAccountPool();
  const bots = useStoreSelector((state) => state.bots);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const driverKind = accounts[0]?.driverKind;
  if (!driverKind || accounts.length < 2) return null;
  const on = poolOn(settings, driverKind);
  const counts = accounts.map((account) => ({ account, bots: bots.filter((bot) => bot.modelSelection?.instanceId === account.instanceId).length }));
  const busiest = counts.sort((a, b) => b.bots - a.bots)[0];
  const inUse = busiest && busiest.bots > 0 ? `${accountLabel(busiest.account)} (${busiest.bots} ${busiest.bots === 1 ? "bot" : "bots"})` : "";

  const toggle = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ providers: { [driverKind]: next } }) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-growth99="pool-accounts" className="rounded-xl border border-hairline/50 bg-panel/40 px-3 py-2.5">
      <div className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <span id="g99-pool-accounts" className="block text-[14px] font-medium text-ink">Pool accounts</span>
          <span className="block text-[12px] leading-relaxed text-ink-secondary">
            {otherSignInOfSameSubscription(accounts[0]!, accounts[1]!)
              ? "Bots use one account; another one stands in when it is signed out. This provider does not allow moving between sign-ins of the same plan at a usage limit, so at a limit bots wait or use their backup AIs."
              : `Bots use one account until it reaches a usage limit, then the next one that can run, and go back once the first resets. Every bot on these ${accounts.length} accounts uses the pool; no bot needs its own backups.`}
          </span>
        </span>
        <Switch checked={on} disabled={busy} aria-labelledby="g99-pool-accounts" onClick={() => void toggle(!on)} className="mt-0.5" />
      </div>
      {on && <p className="mt-1 text-[12px] text-ink-secondary">{`Use accounts: fill first, in the order listed above.${inUse ? ` In use now: ${inUse}.` : ""}`}</p>}
      {error && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}
    </div>
  );
}

/** The model menu's providers with each pooled provider once (see `pooledDuplicates`), unless the bot is kept on one
 * account. Upstream's menu, its Advanced rail and the Version 6 panes all list these. */
export function usePooledPicker(listed: InstanceInfo[], botId: string, inUse: string): InstanceInfo[] {
  const settings = useAccountPool();
  return useMemo(() => {
    if (settings.pinned?.[botId] === true) return listed;
    const hidden = new Set(pooledDuplicates(listed, settings, inUse));
    return hidden.size ? listed.filter((instance) => !hidden.has(instance.instanceId)) : listed;
  }, [listed, settings, botId, inUse]);
}

/** The model menu's providers with every account of a pooled provider named as the provider ("Antigravity (Google)"),
 * not as the account in use, unless the bot is kept on one account. */
export function usePoolNames(listed: InstanceInfo[], botId: string): InstanceInfo[] {
  const settings = useAccountPool();
  return useMemo(() => poolNamed(listed, settings, botId), [listed, settings, botId]);
}

export function poolNamed<T extends Pick<InstanceInfo, "driverKind" | "displayName" | "access">>(listed: T[], settings: PoolSettings, botId: string): T[] {
  if (settings.pinned?.[botId] === true) return listed;
  const named = (instance: T) => {
    const label = planProviderLabel(instance);
    if (!label || !poolOn(settings, instance.driverKind)) return undefined;
    return listed.filter((other) => other.driverKind === instance.driverKind).length > 1 ? label : undefined;
  };
  return listed.some(named) ? listed.map((instance) => { const label = named(instance); return label ? { ...instance, displayName: label } : instance; }) : listed;
}

/** What the model menu says under a pooled provider: how many accounts and how the server uses them, never which account
 * is in use, as the pool is one entry. */
export function poolLine(count: number, sameSubscription: boolean): string {
  return `Pool of ${count} accounts · ${sameSubscription ? "another stands in if the one in use is signed out" : "moves to the next at a usage limit"}`;
}

/** In the chat's model menu, a pooled provider shows once and this line says so; the server picks the account. "Pick one
 * account" lists every account: an admin keeps the bot on the one picked, until "Use the whole pool"; a member's pick
 * stays on their own chat, as every member's model pick does, and only their menu lists the accounts. */
export function PoolMenuLine({ instanceId, botId }: { instanceId: string; botId: string }) {
  const settings = useAccountPool();
  const instances = useStoreSelector((state) => state.instances);
  const [busy, setBusy] = useState(false);
  const admin = useOwnerOrAdmin() !== false;
  const active = instances.find((instance) => instance.instanceId === instanceId);
  const pinned = settings.pinned?.[botId] === true;
  const pool = active && poolOn(settings, active.driverKind) ? instances.filter((instance) => instance.driverKind === active.driverKind) : [];
  const pin = async (next: boolean) => {
    if (!admin || (!serverPinned(botId) && ownPick(settings, botId))) {
      setOwnPick(botId, next);
      return;
    }
    setBusy(true);
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ pin: { botId, pinned: next } }) }));
    } catch {
      // the line keeps saying what the bot uses
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {active && pool.length > 1 && (
        <div data-growth99="pool-line" className="flex items-center gap-2 px-3 pb-1 pt-2 text-[12px] text-ink-secondary">
          <span className="min-w-0 flex-1 truncate" title={admin ? pool.map(accountLabel).join("\n") : undefined}>
            {pinned ? `One account: ${accountLabel(active)}` : poolLine(pool.length, otherSignInOfSameSubscription(pool[0]!, pool[1]!))}
          </span>
          <button type="button" disabled={busy} className="shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-menu-hover disabled:opacity-50"
            onClick={() => void pin(!pinned)}>{pinned ? "Use the whole pool" : "Pick one account"}</button>
        </div>
      )}
    </>
  );
}

/** How a pooled provider's one entry in the model menu reads: "Antigravity · Pool of 3 accounts" and how the server moves
 * between them. Null for a provider the menu lists account by account (not pooled, or the bot is kept on one). */
export function poolEntryWords(
  group: { instance: Pick<InstanceInfo, "instanceId" | "driverKind">; provider: string },
  groups: readonly { instance: Pick<InstanceInfo, "driverKind"> }[],
  instances: readonly Pick<InstanceInfo, "instanceId" | "driverKind">[],
  settings: PoolSettings,
): { label: string; heading: string; line: string; how: string } | null {
  const driver = group.instance.driverKind;
  if (!poolOn(settings, driver) || groups.filter((other) => other.instance.driverKind === driver).length !== 1) return null;
  const accounts = instances.filter((instance) => instance.driverKind === driver);
  if (accounts.length < 2) return null;
  const line = `Pool of ${accounts.length} accounts`;
  const other = accounts.find((account) => account.instanceId !== group.instance.instanceId)!;
  return {
    label: group.provider,
    heading: `${group.provider} · ${line}`,
    line,
    how: otherSignInOfSameSubscription(group.instance, other)
      ? "One shared entry: the server uses one account and another stands in while it is signed out."
      : "One shared entry: the server moves to the next account when one reaches its usage limit.",
  };
}

type PoolAccount =Pick<InstanceInfo, "instanceId" | "driverKind"> & { snapshot?: { authenticated?: boolean; state?: string } };

const canRun = (account: PoolAccount) => account.snapshot?.authenticated === true && account.snapshot.state !== "unavailable";

/** The account a pooled provider's one entry stands for: the one in use while it is signed in, else the first signed-in
 * account, so a signed-out account never makes the whole pool read "Sign in". */
export function poolEntry<T extends PoolAccount>(accounts: readonly T[], inUse: string): T | undefined {
  const current = accounts.find((account) => account.instanceId === inUse);
  return (current && canRun(current) ? current : undefined) ?? accounts.find(canRun) ?? current ?? accounts[0];
}

/** The accounts of pooled providers the menu leaves out: all but one per provider (`poolEntry`). */
export function pooledDuplicates(instances: readonly PoolAccount[], settings: PoolSettings, inUse: string): string[] {
  const byProvider = new Map<string, PoolAccount[]>();
  for (const instance of instances) {
    if (!poolOn(settings, instance.driverKind)) continue;
    byProvider.set(instance.driverKind, [...(byProvider.get(instance.driverKind) ?? []), instance]);
  }
  const hidden: string[] = [];
  for (const accounts of byProvider.values()) {
    if (accounts.length < 2) continue;
    const kept = poolEntry(accounts, inUse)?.instanceId;
    hidden.push(...accounts.filter((account) => account.instanceId !== kept).map((account) => account.instanceId));
  }
  return hidden;
}
