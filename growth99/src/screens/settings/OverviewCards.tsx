// Growth99 customization: Settings → Overview as Version 6 draws it: the server's hero (its address, Running, the version
// and how long it has been up, Check for updates), four tiles (Devices, AI providers, People, Vault items), Health
// (the bots' sandbox, automations, storage, backups) and Address and sign-in. Every number is one Settings already reads;
// the actions open upstream's own pages and rows. Upstream's Overview groups stay below for what this does not cover.
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlignLeft, Box, ChevronRight, Download, Globe, KeyRound, Lock, Monitor, RefreshCw, Sparkles, Users, Zap } from "lucide-react";

import { useSettingsShell } from "@/components/settings/settings-shell";
import type { SettingsPageId } from "@/components/settings/settings-index";
import { appVersion } from "@/lib/app-links";
import { botSandboxLines } from "@/lib/bot-sandbox";
import { serverFetch } from "@/lib/relay-server";
import { isRoutineProblemRun } from "@/lib/routines";
import { storageSummary } from "@/lib/storage-report";
import { useDevices } from "@/lib/use-devices";
import { useStorageReport } from "@/lib/use-storage-report";
import { listVault } from "@/lib/vault";
import { api } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { useSuperAdmin } from "../../me";
import { usePageHost } from "./PageHost";

const OVERVIEW_PATH = "/api/growth99/settings/overview";

/** "Up for 14 days", "Up for 3 hours", "Up for 5 minutes". */
export function upFor(startedAt: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - startedAt) / 60_000));
  const [count, unit] = minutes >= 2 * 24 * 60 ? [Math.floor(minutes / (24 * 60)), "day"] : minutes >= 120 ? [Math.floor(minutes / 60), "hour"] : [minutes, "minute"];
  return `Up for ${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** "12.4 GB", "512 MB". */
export function bytesLabel(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) { value /= 1000; unit += 1; }
  return `${unit >= 3 && value < 100 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

function useJson<T>(path: string, enabled: boolean, read: (path: string) => Promise<T>): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void read(path).then((next) => { if (alive) setValue(next); }).catch(() => {});
    return () => { alive = false; };
  }, [path, enabled, read]);
  return value;
}

const readApi = <T,>(path: string) => api<T>(path);
const readEnvironment = (path: string) => serverFetch(path).then((res) => (res.ok ? res.json() : null));
const readVault = () => listVault();

export function OverviewCards() {
  const { page, ctx } = useSettingsShell();
  const on = page === "overview" && !ctx.client;
  const host = usePageHost("overview", on, "start", "overview");
  return host ? createPortal(<Overview />, host) : null;
}

function Overview() {
  const { ctx, place, go } = useSettingsShell();
  const superAdmin = useSuperAdmin();
  const overview = useJson<{ startedAt: number }>(OVERVIEW_PATH, ctx.admin, readApi);
  const versionBlock = () => document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-block="version"] .ui-button');
  const [check, setCheck] = useState<string | null>(null);
  useEffect(() => {
    const look = () => setCheck(versionBlock()?.textContent?.trim() || null);
    look();
    const root = document.querySelector('[data-look="settings"]');
    const observer = new MutationObserver(look);
    if (root) observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);
  return <>
    <section data-g99-hero="" aria-labelledby="g99-hero-title">
      <span aria-hidden="true" data-g99-hero-mark=""><Globe size={22} /></span>
      <div data-g99-hero-text="">
        <span data-g99-hero-label="">Your server</span>
        <h2 id="g99-hero-title">{place.name}</h2>
        <div data-g99-hero-chips="">
          <span data-g99-glass=""><span aria-hidden="true" data-g99-live="" />Running</span>
          {superAdmin && <span data-g99-glass="">{`Version ${appVersion()}`}</span>}
          {overview && <span data-g99-glass="">{upFor(overview.startedAt)}</span>}
        </div>
      </div>
      {superAdmin && check && (
        <div data-g99-hero-actions="">
          <button type="button" data-g99-glass-button="" onClick={() => versionBlock()?.click()}><RefreshCw size={16} aria-hidden="true" />{check}</button>
        </div>
      )}
    </section>
    {ctx.admin && <Tiles go={go} />}
    {ctx.admin && <Health go={go} superAdmin={superAdmin} />}
    {ctx.admin && <AddressCard go={go} />}
  </>;
}

function Tile({ icon, value, label, line, tone, onOpen }: { icon: ReactNode; value: string; label: string; line: string; tone?: "warning"; onOpen: () => void }) {
  return (
    <button type="button" data-g99-tile="" onClick={onOpen}>
      <span data-g99-tile-top=""><span aria-hidden="true" data-g99-tile-icon="">{icon}</span><ChevronRight size={16} aria-hidden="true" /></span>
      <span data-g99-tile-value="">{value}</span>
      <span data-g99-tile-label="">{label}</span>
      <span data-g99-tile-line={tone ?? ""}>{line}</span>
    </button>
  );
}

function Tiles({ go }: { go: (page: SettingsPageId, anchor?: string) => void }) {
  const { ctx, place } = useSettingsShell();
  const { devices, loaded } = useDevices({ here: ctx.here, client: ctx.client, name: place.name, kind: place.kind });
  const instances = useStoreSelector((state) => state.instances);
  const signIn = useStoreSelector((state) => (state.config as { signIn?: { admins?: unknown; members?: unknown } } | null)?.signIn);
  const vault = useJson("/api/vault", true, readVault);
  const others = loaded ? devices.filter((device) => !device.here) : [];
  const online = others.filter((device) => device.status === "online").length;
  const ready = instances.filter((instance) => instance.snapshot.state === "available" && instance.snapshot.authenticated !== false).length;
  const attention = instances.filter((instance) => instance.snapshot.state === "available" && instance.snapshot.authenticated === false).length;
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);
  const admins = list(signIn?.admins).length;
  const people = new Set([...list(signIn?.admins), ...list(signIn?.members)]).size;
  const vaultCount = vault ? vault.logins.length + vault.secrets.length : null;
  const twoStep = vault ? vault.logins.filter((login) => login.hasTotp).length : 0;
  return (
    <div data-g99-tiles="">
      <Tile icon={<Monitor size={17} />} value={loaded ? String(others.length) : "–"} label="Devices" line={`${online} online now`} onOpen={() => go("devices")} />
      <Tile icon={<Sparkles size={17} />} value={String(ready)} label="AI providers" line={attention ? `${attention} ${attention === 1 ? "needs" : "need"} attention` : ready ? "All ready" : "None set up yet"}
        tone={attention ? "warning" : undefined} onOpen={() => go("ai", "providers")} />
      <Tile icon={<Users size={17} />} value={String(people)} label="People" line={people && admins === people ? "All admins" : `${admins} ${admins === 1 ? "admin" : "admins"}`} onOpen={() => go("people")} />
      <Tile icon={<Lock size={17} />} value={vaultCount === null ? "–" : String(vaultCount)} label="Vault items" line={twoStep ? `${twoStep} with 2-step` : "Passwords and keys"} onOpen={() => go("vault")} />
    </div>
  );
}

function HealthRow({ icon, title, line, children }: { icon: ReactNode; title: string; line: string; children?: ReactNode }) {
  return (
    <div data-g99-health-row="">
      <span aria-hidden="true" data-g99-row-icon="">{icon}</span>
      <div data-g99-row-text=""><div>{title}</div><div>{line}</div></div>
      {children && <div data-g99-row-end="">{children}</div>}
    </div>
  );
}

function Health({ go, superAdmin }: { go: (page: SettingsPageId, anchor?: string) => void; superAdmin: boolean }) {
  const sandbox = useStoreSelector((state) => state.config?.botSandbox);
  const routines = useStoreSelector((state) => state.routines);
  const runs = useStoreSelector((state) => state.routineRuns);
  const storage = useStorageReport({ enabled: true });
  const summary = storage.status === "ready" ? storageSummary(storage.answer) : null;
  const waiting = new Set(runs.filter((run) => !run.seenAt && isRoutineProblemRun(run)).map((run) => run.routineId));
  const stopped = routines.filter((routine) => waiting.has(routine.id)).length;
  const lines = sandbox ? botSandboxLines(sandbox, window.location.hostname) : null;
  return (
    <section data-g99-card="health" aria-labelledby="g99-health-title">
      <div data-g99-card-head="">
        <h3 id="g99-health-title">Health</h3>
        <button type="button" data-g99-link="" onClick={() => go("data")}>Open data</button>
      </div>
      <div data-g99-rows="">
        {superAdmin && lines && (
          <HealthRow icon={<Box size={17} />} title="Bots' sandbox" line={lines.detail}>
            <span data-g99-pill={lines.tone === "danger" ? "warning" : lines.tone === "ok" ? "success" : "neutral"}><span aria-hidden="true" />{lines.value}</span>
          </HealthRow>
        )}
        <HealthRow icon={<Zap size={17} />} title="Automations"
          line={routines.length === 0 ? "No automations yet." : `${routines.length} ${routines.length === 1 ? "automation" : "automations"}${stopped ? `, ${stopped} stopped and waiting on you.` : ", all running as planned."}`}>
          {stopped > 0 && <span data-g99-pill="warning"><span aria-hidden="true" />{`${stopped} need${stopped === 1 ? "s" : ""} you`}</span>}
        </HealthRow>
        {summary && (
          <HealthRow icon={<AlignLeft size={17} />} title="Storage" line={`${bytesLabel(summary.usedBytes)} of ${bytesLabel(summary.sizeBytes)} used`}>
            <span data-g99-bar={summary.percent >= 95 ? "danger" : summary.percent >= 75 ? "warning" : "ok"} data-g99-wide="" aria-hidden="true"><span style={{ width: `${Math.max(2, summary.percent)}%` }} /></span>
          </HealthRow>
        )}
        <HealthRow icon={<Download size={17} />} title="Backups" line="A password-protected backup of every bot and conversation, saved where you choose.">
          <button type="button" className="ui-button" onClick={() => go("transfer")}>Back up now</button>
        </HealthRow>
      </div>
    </section>
  );
}

function AddressCard({ go }: { go: (page: SettingsPageId, anchor?: string) => void }) {
  const domain = useJson<{ publicUrl?: string } | null>("/api/settings/custom-domain", true, readApi);
  const environment = useJson<{ capabilities?: { emailSignIn?: boolean } } | null>("/.well-known/openmausbot/environment", true, readEnvironment);
  const address = domain?.publicUrl || window.location.origin;
  const email = environment?.capabilities?.emailSignIn === true;
  const change = () => {
    const block = document.querySelector<HTMLElement>('[data-look="settings"] [data-settings-page-body="overview"] [data-advanced-section="address"], [data-look="settings"] [data-settings-page-body="overview"] [data-settings-block="address"]');
    if (block) block.scrollIntoView({ behavior: "smooth", block: "start" });
    else go("overview", "address");
  };
  return (
    <section data-g99-card="address" aria-labelledby="g99-address-title">
      <div data-g99-card-head=""><h3 id="g99-address-title">Address and sign-in</h3></div>
      <div data-g99-rows="">
        <HealthRow icon={<Globe size={17} />} title="Your domain" line={address}>
          <button type="button" className="ui-button" onClick={change}>Change</button>
        </HealthRow>
        <HealthRow icon={<KeyRound size={17} />} title="Sign-in"
          line={email ? "People sign in with a one-time code sent to their email." : "People sign in with an invite link or a pairing code."}>
          <span data-g99-pill="neutral">{email ? "Email codes" : "Pairing codes"}</span>
        </HealthRow>
      </div>
    </section>
  );
}
