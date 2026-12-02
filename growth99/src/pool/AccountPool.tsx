// Growth99 customization: pool a provider's accounts (Settings → AI, on the provider's accounts card), and show the pool
// in the chat's model menu. The server does the switching (growth99/server/account-pool/pool.ts); this is the switch and
// the line that says which account is in use.
import { useState, useSyncExternalStore } from "react";

import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { api } from "@/state/api";
import { engineDisplayName } from "@/lib/engine-name";

export const POOL_PATH = "/api/growth99/account-pool";

export interface PoolSettings {
  enabled: boolean;
  otherProviders: boolean;
  providers?: Record<string, boolean>;
}

const OFF: PoolSettings = { enabled: false, otherProviders: false };
let current: PoolSettings = OFF;
const watchers = new Set<() => void>();

export function setAccountPool(next: unknown): void {
  if (!next || typeof next !== "object") return;
  const providers = Reflect.get(next, "providers");
  current = {
    enabled: Reflect.get(next, "enabled") === true,
    otherProviders: Reflect.get(next, "otherProviders") === true,
    ...(providers && typeof providers === "object" ? { providers: providers as Record<string, boolean> } : {}),
  };
  for (const watch of watchers) watch();
}

export function useAccountPool(): PoolSettings {
  return useSyncExternalStore((watch) => { watchers.add(watch); return () => watchers.delete(watch); }, () => current, () => OFF);
}

export function poolOn(settings: PoolSettings, driverKind: string): boolean {
  return settings.providers?.[driverKind] ?? settings.enabled;
}

/** Providers whose subscription terms forbid moving between sign-ins of one plan at a limit; upstream enforces it. */
const ONE_PLAN_DRIVERS = new Set(["claudeAgent", "codex", "grokAgent"]);

export function accountLabel(instance: Pick<InstanceInfo, "instanceId" | "displayName" | "snapshot">): string {
  return instance.snapshot.account?.email?.trim() || engineDisplayName(instance);
}

/** The "Pool accounts" switch on a provider's accounts card. */
export function PoolAccountsSwitch({ accounts }: { accounts: readonly InstanceInfo[] }) {
  const settings = useAccountPool();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const driverKind = accounts[0]?.driverKind;
  if (!driverKind || accounts.length < 2) return null;
  const on = poolOn(settings, driverKind);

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
      {on && <p className="mt-1 text-[12px] text-ink-secondary">Use accounts: fill first, in the order listed above.</p>}
      {error && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}
    </div>
  );
}

/** "Pool of 4 accounts · ted@… in use", at the top of the chat's model menu, when the thread's provider is pooled. */
export function PoolMenuLine({ instanceId }: { instanceId: string }) {
  const settings = useAccountPool();
  const instances = useStoreSelector((state) => state.instances);
  const active = instances.find((instance) => instance.instanceId === instanceId);
  if (!active || !poolOn(settings, active.driverKind)) return null;
  const pool = instances.filter((instance) => instance.driverKind === active.driverKind);
  if (pool.length < 2) return null;
  return (
    <div data-growth99="pool-line" className="truncate px-3 pb-1 pt-2 text-[12px] text-ink-secondary" title={pool.map(accountLabel).join("\n")}>
      Pool of {pool.length} accounts · {accountLabel(active)} in use
    </div>
  );
}
