// Growth99 customization: the Version 6 settings nav's counts beside Devices, People, AI and Vault. Each is read from
// what Settings already reads (the device list, the sign-in lists, the AI accounts, the Vault list) and drawn by
// growth99/src/theme/screens/settings.css from `data-g99-count`. A count that cannot be read is left out.
import { useEffect, useState } from "react";

import { useSettingsShell } from "@/components/settings/settings-shell";
import { useDevices } from "@/lib/use-devices";
import { listVault } from "@/lib/vault";
import { useStoreSelector } from "@/state/store-select";

export type NavCountMap = Partial<Record<"devices" | "people" | "ai" | "vault", string>>;

export function navCounts(input: { devices: number | null; people: number | null; aiReady: number | null; vault: number | null }): NavCountMap {
  const counts: NavCountMap = {};
  if (input.devices) counts.devices = String(input.devices);
  if (input.people) counts.people = String(input.people);
  if (input.aiReady) counts.ai = `${input.aiReady} ready`;
  if (input.vault) counts.vault = String(input.vault);
  return counts;
}

function useVaultCount(): number | null {
  const [count, setCount] = useState<number | null>(null);
  const { page } = useSettingsShell();
  useEffect(() => {
    let alive = true;
    void listVault().then((list) => { if (alive) setCount(list.logins.length + list.secrets.length); }).catch(() => {});
    return () => { alive = false; };
  }, [page]);
  return count;
}

export function NavCounts() {
  const { ctx, place } = useSettingsShell();
  const { devices, loaded } = useDevices({ here: ctx.here, client: ctx.client, name: place.name, kind: place.kind });
  const signIn = useStoreSelector((state) => (state.config as { signIn?: { admins?: unknown; members?: unknown } } | null)?.signIn);
  const aiReady = useStoreSelector((state) => state.instances.filter((instance) => instance.snapshot.state === "available").length);
  const vault = useVaultCount();
  const people = signIn ? new Set([...(Array.isArray(signIn.admins) ? signIn.admins : []), ...(Array.isArray(signIn.members) ? signIn.members : [])]
    .filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim().toLowerCase())).size : null;
  const counts = navCounts({ devices: loaded ? devices.filter((device) => !device.here).length : null, people, aiReady: ctx.admin ? aiReady : null, vault });
  const key = JSON.stringify(counts);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const wanted = JSON.parse(key) as NavCountMap;
    const mark = () => {
      for (const button of root.querySelectorAll<HTMLElement>("nav button[data-settings-page]")) {
        const count = wanted[button.getAttribute("data-settings-page") as keyof NavCountMap];
        if (count && button.getAttribute("data-g99-count") !== count) button.setAttribute("data-g99-count", count);
        else if (!count && button.hasAttribute("data-g99-count")) button.removeAttribute("data-g99-count");
      }
    };
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [key]);
  return null;
}
