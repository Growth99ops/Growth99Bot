// Growth99 customization: Settings → Devices draws a computer seen today with a solid edge and one away longer with a
// dashed edge, as the design's legend says. It reads the same device list upstream's page shows.
import { useEffect } from "react";

import { useSettingsShell } from "@/components/settings/settings-shell";
import { useDevices } from "@/lib/use-devices";
import { countDevices, setDevicesSeen } from "./devices-seen";

function seenToday(lastSeen: number | undefined, online: boolean): boolean {
  if (online) return true;
  if (!lastSeen) return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return lastSeen >= start.getTime();
}

export function DevicesSeen() {
  const shell = useSettingsShell();
  return shell.page === "devices" ? <Marks /> : null;
}

function Marks() {
  const { ctx, place } = useSettingsShell();
  const { devices } = useDevices({ here: ctx.here, client: ctx.client, name: place.name, kind: place.kind });
  useEffect(() => { setDevicesSeen(countDevices(devices)); }, [devices]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const today = new Set(devices.filter((device) => seenToday(device.lastSeen, device.status === "online")).map((device) => device.id));
    const mark = () => {
      for (const row of root.querySelectorAll<HTMLElement>("[data-device-row]")) {
        const on = today.has(row.getAttribute("data-device-row") ?? "");
        if (on !== row.hasAttribute("data-g99-seen-today")) row.toggleAttribute("data-g99-seen-today", on);
      }
    };
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [devices]);
  return null;
}
