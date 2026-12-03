// Growth99 customization: pool a provider's accounts (Settings → AI, on the provider's accounts card), and show the pool
// in the chat's model menu. The server does the switching (growth99/server/account-pool/pool.ts); this is the switch and
// the line that says which account is in use.
import { useState } from "react";

import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { api } from "@/state/api";
import { engineDisplayName } from "@/lib/engine-name";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { POOL_PATH, poolOn, setAccountPool, useAccountPool, type PoolSettings } from "./pool-settings";

/** Providers whose subscription terms forbid moving between sign-ins of one plan at a limit; upstream enforces it. */
const ONE_PLAN_DRIVERS = new Set(["claudeAgent", "codex", "grokAgent"]);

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
      <label className="flex cursor-pointer items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium text-ink">Pool accounts</span>
          <span className="block text-[12px] leading-relaxed text-ink-secondary">
            {ONE_PLAN_DRIVERS.has(driverKind)
              ? "Bots use one account; another one stands in when it is signed out. This provider does not allow moving between sign-ins of the same plan at a usage limit, so at a limit bots wait or use their backup AIs."
              : `Bots use one account until it reaches a usage limit, then the next one that can run, and go back once the first resets. Every bot on these ${accounts.length} accounts uses the pool; no bot needs its own backups.`}
          </span>
        </span>
        <input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(event) => void toggle(event.target.checked)} className="mt-1 accent-accent" aria-label="Pool accounts" />
      </label>
      {on && <p className="mt-1 text-[12px] text-ink-secondary">{`Use accounts: fill first, in the order listed above.${inUse ? ` In use now: ${inUse}.` : ""}`}</p>}
      {error && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}
    </div>
  );
}

/** In the chat's model menu, a pooled provider shows once: "Pool of 4 accounts · ted@… in use" above the account the
 * thread is on (or the provider's first account), with its other accounts' groups hidden; the server moves between
 * them. "Pick one account" lists every account and keeps the bot on the one picked, until "Use the whole pool". */
export function PoolMenuLine({ instanceId, botId }: { instanceId: string; botId: string }) {
  const settings = useAccountPool();
  const instances = useStoreSelector((state) => state.instances);
  const [busy, setBusy] = useState(false);
  const admin = useOwnerOrAdmin() !== false;
  const active = instances.find((instance) => instance.instanceId === instanceId);
  const pinned = settings.pinned?.[botId] === true;
  const hidden = pinned ? [] : pooledDuplicates(instances, settings, instanceId);
  const pool = active && poolOn(settings, active.driverKind) ? instances.filter((instance) => instance.driverKind === active.driverKind) : [];
  const css = hidden.length ? `${hidden.map((id) => `[data-simple-provider="${id.replace(/["\\]/g, "")}"]`).join(",\n")} { display: none !important; }` : "";
  const pin = async (next: boolean) => {
    setBusy(true);
    try {
      setAccountPool(await api<PoolSettings>(POOL_PATH, { method: "PUT", body: JSON.stringify({ pin: { botId, pinned: next } }) }));
    } catch {
      // members cannot change it; the line keeps saying what the bot uses
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {css && <style data-growth99="pool-menu">{css}</style>}
      {active && pool.length > 1 && (
        <div data-growth99="pool-line" className="flex items-center gap-2 px-3 pb-1 pt-2 text-[12px] text-ink-secondary">
          <span className="min-w-0 flex-1 truncate" title={pool.map(accountLabel).join("\n")}>
            {pinned ? `One account: ${accountLabel(active)}` : `Pool of ${pool.length} accounts · ${accountLabel(active)} in use`}
          </span>
          {admin && (
            <button type="button" disabled={busy} className="shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-menu-hover disabled:opacity-50"
              onClick={() => void pin(!pinned)}>{pinned ? "Use the whole pool" : "Pick one account"}</button>
          )}
        </div>
      )}
    </>
  );
}

/** The accounts of pooled providers the menu leaves out: all but one per provider, keeping the one in use. */
export function pooledDuplicates(instances: readonly Pick<InstanceInfo, "instanceId" | "driverKind">[], settings: PoolSettings, inUse: string): string[] {
  const byProvider = new Map<string, string[]>();
  for (const instance of instances) {
    if (!poolOn(settings, instance.driverKind)) continue;
    byProvider.set(instance.driverKind, [...(byProvider.get(instance.driverKind) ?? []), instance.instanceId]);
  }
  const hidden: string[] = [];
  for (const ids of byProvider.values()) {
    if (ids.length < 2) continue;
    const kept = ids.includes(inUse) ? inUse : ids[0];
    hidden.push(...ids.filter((id) => id !== kept));
  }
  return hidden;
}
