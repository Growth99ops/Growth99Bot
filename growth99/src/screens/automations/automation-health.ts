// Growth99 customization: the server's word on automations (health-state.ts) for React: read again whenever an
// automation is switched on or off or changed.
import { useEffect, useSyncExternalStore } from "react";

import { useStoreSelector } from "@/state/store-select";
import { healthNow, refreshAutomationHealth, subscribeHealth, type AutomationHealthState } from "./health-state";

export type { AutoPause, AutomationHealthState } from "./health-state";
export { refreshAutomationHealth, serverZoneNow } from "./health-state";

export function useAutomationHealth(): AutomationHealthState {
  const key = useStoreSelector((s) => s.routines.map((routine) => `${routine.id}:${routine.enabled ? 1 : 0}:${routine.updatedAt}`).join(","));
  useEffect(() => { refreshAutomationHealth(key); }, [key]);
  return useSyncExternalStore(subscribeHealth, healthNow, healthNow);
}

/** The zone schedules tell time in, as far as this app knows it. */
export const useServerZone = (): string | null => useAutomationHealth().timeZone;
