// Growth99 customization: Settings → AI → "Hide unused", so the provider list shows only what is really used. It hides
// (never removes) every provider or account that is not connected and that no bot, backup AI or new-bot default uses,
// with upstream's own Hide (PATCH hidden); each one comes back with Unhide under More providers. The server still refuses
// one that is in use, and that one stays.
import { useState } from "react";
import { EyeOff } from "lucide-react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { engineDisplayName } from "@/lib/engine-name";
import { api } from "@/state/api";
import type { Bot, InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useShowInstances } from "@/state/use-show-instances";

type Provider = Pick<InstanceInfo, "instanceId" | "readOnly" | "policy"> & { snapshot: Pick<InstanceInfo["snapshot"], "state" | "authenticated"> };
type UsingBot = Pick<Bot, "modelSelection" | "fallback">;

/** Not set up here, or signed out, and nothing points at it. A provider whose checks have not answered yet is not
 * "not set up": only a finished check that says unavailable or signed out counts. */
export function unusedProviders<T extends Provider>(instances: readonly T[], bots: readonly UsingBot[]): T[] {
  const used = new Set(bots.flatMap((bot) => [bot.modelSelection?.instanceId, ...(bot.fallback ?? []).map((backup) => backup.instanceId)]));
  return instances.filter((instance) => !instance.readOnly && !instance.policy && !used.has(instance.instanceId)
    && (instance.snapshot.state === "unavailable" || instance.snapshot.authenticated === false));
}

export function HideUnusedButton() {
  const instances = useStoreSelector((state) => state.instances);
  const bots = useStoreSelector((state) => state.bots);
  const showInstances = useShowInstances();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const unused = unusedProviders(instances, bots);

  const hideAll = async () => {
    setBusy(true);
    setResult(null);
    let hidden = 0, kept = 0, answer: unknown;
    for (const instance of unused) {
      try {
        answer = await api(`/api/instances/${encodeURIComponent(instance.instanceId)}`, { method: "PATCH", body: JSON.stringify({ hidden: true }) });
        hidden += 1;
      } catch {
        kept += 1;
      }
    }
    await showInstances(answer).catch(() => {});
    setBusy(false);
    setOpen(false);
    setResult(`Hid ${hidden} ${hidden === 1 ? "provider" : "providers"}.${kept ? ` ${kept} still in use stayed.` : ""} Unhide any of them under More providers.`);
  };

  return (
    <>
      <button type="button" className="ui-button" data-g99-hide-unused="" disabled={busy || unused.length === 0}
        title={unused.length ? `Hide ${unused.length} providers that are not connected and that no bot uses` : "Every provider listed is connected or in use"}
        onClick={() => setOpen(true)}>
        <EyeOff size={16} aria-hidden="true" />{unused.length ? `Hide unused (${unused.length})` : "Hide unused"}
      </button>
      {result && <span role="status" className="sr-only">{result}</span>}
      <ConfirmDialog
        open={open}
        title="Hide unused providers?"
        body={<>
          <p>These are not connected and no bot, backup AI or new-bot default uses them. They leave Settings and every model list; their sign-ins and apps stay as they are. Unhide any of them under More providers.</p>
          <ul data-g99-unused-list="" className="mt-2 list-disc ps-5">{unused.map((instance) => <li key={instance.instanceId}>{engineDisplayName(instance)}</li>)}</ul>
        </>}
        confirmLabel={`Hide ${unused.length}`}
        tone="neutral"
        pending={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => void hideAll()}
      />
    </>
  );
}
