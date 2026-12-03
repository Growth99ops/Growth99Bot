// Growth99 customization: Settings → Account in Simple mode: the person's name, the time zone times are shown in, and
// signing out of this browser. Each row is upstream's own control or call.
import { useEffect, useState } from "react";

import { ProfileSummaryRow } from "@/components/ProfileSettings";
import { SettingRow, SettingsGroup, SettingsRows } from "@/components/SettingsPrimitives";
import { useYou } from "@/components/settings/account-summary";
import { useSettingsShell } from "@/components/settings/settings-shell";
import { SignOutConfirm } from "@/components/settings/SignOutConfirm";
import { api } from "@/state/api";
import { signedInAdmin } from "../../me";

/** "India Standard Time (Asia/Kolkata)", or the zone's name alone where the browser has no long name for it. */
export function zoneLabel(zone: string, at = new Date()): string {
  try {
    const long = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "long" }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value;
    return long && long !== zone ? `${long} (${zone})` : zone;
  } catch {
    return zone;
  }
}

export function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function AccountSection() {
  const { place } = useSettingsShell();
  const { profile, session } = useYou();
  const [signingOut, setSigningOut] = useState(false);
  const [serverZone, setServerZone] = useState<string | null>(null);
  const here = browserZone();
  useEffect(() => {
    if (!signedInAdmin()) return;
    let current = true;
    api<{ timeZone?: string }>("/api/time-zone").then((answer) => { if (current && answer.timeZone) setServerZone(answer.timeZone); }).catch(() => {});
    return () => { current = false; };
  }, []);
  return <>
    <SettingsGroup label="You" block="you">
      <SettingsRows><ProfileSummaryRow /></SettingsRows>
    </SettingsGroup>
    <SettingsGroup label="Time zone" block="time-zone">
      <SettingsRows>
        <SettingRow title={zoneLabel(here)} subtitle="Dates and times in the app are shown in this time zone, from this device's clock.">{null}</SettingRow>
        {serverZone && serverZone !== here && (
          <SettingRow title={`The server keeps time in ${zoneLabel(serverZone)}`} subtitle="Automation times are converted to your time zone when shown.">{null}</SettingRow>
        )}
      </SettingsRows>
    </SettingsGroup>
    {session?.kind === "session" && (
      <SettingsGroup label="Sign out" block="mausbot-account">
        <SettingsRows>
          <SettingRow title={profile?.email ? `Signed in as ${profile.email}` : `Signed in to ${place.name}`} subtitle="Signing out only affects this browser.">
            <button type="button" data-danger="" className="ui-button" onClick={() => setSigningOut(true)}>Sign out</button>
          </SettingRow>
        </SettingsRows>
        {signingOut && <SignOutConfirm browser here={place.name} onConfirm={() => api("/api/auth/logout", { method: "POST" }).finally(() => location.reload())} onClose={() => setSigningOut(false)} />}
      </SettingsGroup>
    )}
  </>;
}
