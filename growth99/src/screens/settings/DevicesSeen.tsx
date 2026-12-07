// Growth99 customization: Settings → Devices as the design draws it: a strip of counts over the page, and Computers as a
// table (when each was last seen, Online or Away) with All / Online / Away and "Show N more". It reads the same device
// list upstream's page shows; every row stays upstream's, so its name still opens upstream's details and actions.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useSettingsShell } from "@/components/settings/settings-shell";
import type { Device } from "@/lib/devices";
import { useDevices } from "@/lib/use-devices";
import { countDevices, setDevicesSeen } from "./devices-seen";
import { usePageHost } from "./PageHost";

const SHOWN = 6;
const MINUTE = 60_000;

type Filter = "all" | "online" | "away";

export function lastSeenWords(device: Pick<Device, "status" | "lastSeen">, now: number): string {
  if (device.status === "online") return "Now";
  if (!device.lastSeen) return "";
  const minutes = Math.max(0, Math.floor((now - device.lastSeen) / MINUTE));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

const isComputer = (device: Device) => !device.here && (device.kind === "laptop" || device.kind === "desktop");
const isServer = (device: Device) => !device.here && (device.kind === "server" || device.kind === "cloud" || device.kind === "vm");

export function DevicesSeen() {
  const shell = useSettingsShell();
  return shell.page === "devices" ? <Marks /> : null;
}

interface Cells { seen: HTMLElement; status: HTMLElement; device: Device }

function Marks() {
  const { ctx, place } = useSettingsShell();
  const { devices } = useDevices({ here: ctx.here, client: ctx.client, name: place.name, kind: place.kind });
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);
  const [section, setSection] = useState<HTMLElement | null>(null);
  const [cells, setCells] = useState<Cells[]>([]);
  const stats = usePageHost("devices", true, "start", "devices-stats");
  useEffect(() => { setDevicesSeen(countDevices(devices)); }, [devices]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const byId = new Map(devices.map((device) => [device.id, device]));
    const made = new Set<HTMLElement>();
    const place = () => {
      observer.disconnect();
      const found = root.querySelector<HTMLElement>('[data-settings-page-body="devices"] section[data-settings-block="group-computers"]');
      setSection((current) => (current === found ? current : found));
      const next: Cells[] = [];
      for (const row of found?.querySelectorAll<HTMLElement>("[data-device-row]") ?? []) {
        const device = byId.get(row.getAttribute("data-device-row") ?? "");
        const line = row.firstElementChild;
        if (!device || !line) continue;
        const hosts = (["data-g99-dev-seen", "data-g99-dev-status"] as const).map((name) => {
          let host = line.querySelector<HTMLElement>(`:scope > [${name}]`);
          if (!host) {
            host = document.createElement("span");
            host.setAttribute(name, "");
          }
          made.add(host);
          return host;
        });
        const anchor = line.querySelector(":scope > svg") ?? null;
        for (const host of hosts) if (host.parentElement !== line || (anchor && host.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_PRECEDING)) line.insertBefore(host, anchor);
        next.push({ seen: hosts[0]!, status: hosts[1]!, device });
      }
      setCells((current) => (current.length === next.length && current.every((one, index) => one.seen === next[index]!.seen && one.device === next[index]!.device) ? current : next));
      observer.observe(root, { childList: true, subtree: true });
    };
    const observer = new MutationObserver(place);
    place();
    return () => {
      observer.disconnect();
      for (const host of made) host.remove();
    };
  }, [devices]);
  useEffect(() => {
    let index = 0;
    for (const { seen, device } of cells) {
      const row = seen.closest<HTMLElement>("[data-device-row]");
      if (!row) continue;
      const out = filter !== "all" && (filter === "online") !== (device.status === "online");
      row.toggleAttribute("data-g99-dev-out", out);
      row.toggleAttribute("data-g99-dev-extra", !out && !all && index >= SHOWN);
      if (!out) index++;
    }
  }, [cells, filter, all]);
  const computers = devices.filter(isComputer);
  const online = computers.filter((device) => device.status === "online").length;
  const listed = computers.filter((device) => filter === "all" || (filter === "online") === (device.status === "online")).length;
  const head = section?.querySelector<HTMLElement>(":scope > div:first-child > div:first-child") ?? null;
  const rows = section?.querySelector<HTMLElement>(":scope [data-settings-rows]") ?? null;
  const counts: { value: number; label: string }[] = [
    { value: computers.length, label: computers.length === 1 ? "computer paired" : "computers paired" },
    { value: devices.filter((device) => !device.here && device.status === "online").length, label: "online now" },
    { value: devices.filter((device) => device.kind === "phone").length, label: devices.filter((device) => device.kind === "phone").length === 1 ? "phone" : "phones" },
    { value: devices.filter(isServer).length, label: "clouds and servers" },
  ];
  const chips: { key: Filter; label: string }[] = [
    { key: "all", label: `All ${computers.length}` },
    { key: "online", label: `Online ${online}` },
    { key: "away", label: `Away ${computers.length - online}` },
  ];
  return <>
    {stats && createPortal(
      <div data-g99-dev-stats="">
        {counts.map(({ value, label }) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
      </div>, stats)}
    {head && computers.length > 0 && createPortal(
      <div role="group" aria-label="Filter computers" data-g99-dev-filters="">
        {chips.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); setAll(false); }}>{label}</button>
        ))}
      </div>, head)}
    {rows && computers.length > 0 && createPortal(
      <div data-g99-dev-head="" aria-hidden="true"><span>Device</span><span>Last seen</span><span>Status</span></div>, rows)}
    {section && !all && listed > SHOWN && createPortal(
      <button type="button" data-g99-dev-more="" onClick={() => setAll(true)}>{`Show ${listed - SHOWN} more`}</button>, section)}
    {cells.map(({ seen, status, device }) => <Cell key={device.id} seen={seen} status={status} device={device} now={now} />)}
  </>;
}

function Cell({ seen, status, device, now }: { seen: HTMLElement; status: HTMLElement; device: Device; now: number }) {
  const on = device.status === "online";
  return <>
    {createPortal(lastSeenWords(device, now), seen)}
    {createPortal(<span data-tone={on ? "online" : "away"}>{on ? "Online" : "Away"}</span>, status)}
  </>;
}
