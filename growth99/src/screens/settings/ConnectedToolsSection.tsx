// Growth99 customization: Settings → Connected tools in Simple mode. Each tool the server has an account for, with its
// one state, and the way to connect more (upstream's own catalog). A control that cannot be used says why beside it.
import { useEffect, useState } from "react";
import { Loader2, Plug } from "lucide-react";

import { SettingRow, SettingsGroup, SettingsRows } from "@/components/SettingsPrimitives";
import { appCatalogMemory, loadAppCatalog, type AppCatalog } from "@/lib/app-catalog-cache";
import { preloadConnectedApps, type ConnectorInventory } from "@/lib/connected-apps";
import { connectBlocked, setupNote, STATE_LABEL, toolRows } from "./connected-tools";

type Loaded = { inventory: ConnectorInventory; catalog: AppCatalog | null };

const LOAD_LIMIT_MS = 15_000;

function withLimit<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timed out")), LOAD_LIMIT_MS))]);
}

export function ConnectedToolsSection({ onOpenCatalog }: { onOpenCatalog(): void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    Promise.all([withLimit(preloadConnectedApps(attempt > 0)), withLimit(loadAppCatalog()).catch(() => appCatalogMemory())])
      .then(([inventory, catalog]) => { if (current) setLoaded({ inventory, catalog }); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt]);

  const names = new Map((loaded?.catalog?.cards ?? []).map((card) => [card.slug, card.label]));
  const rows = loaded ? toolRows(loaded.inventory.services, names) : [];
  const admin = loaded ? !loaded.inventory.refused : null;
  const blocked = connectBlocked(admin);
  const note = loaded ? setupNote(loaded.catalog?.mode ?? null, loaded.catalog?.setup) : null;

  return <>
    <p className="g99-simple-intro">Tools are apps your bots can use, like email, calendars or GitHub. Connect a tool once, then choose which bots may use it.</p>
    <SettingsGroup label="Your connected tools" block="connected-tools">
      <SettingsRows>
        {!loaded && !failed && <SettingRow title="Checking your tools…" subtitle="This takes a moment."><Loader2 size={16} aria-hidden="true" className="animate-spin" /></SettingRow>}
        {failed && (
          <SettingRow title="Your tools could not be checked" subtitle="The server did not answer in time.">
            <button type="button" className="ui-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
          </SettingRow>
        )}
        {loaded && !loaded.inventory.authoritative && (
          <SettingRow title="Showing the last known state" subtitle="The server could not read its saved connections just now.">
            <button type="button" className="ui-button" onClick={() => setAttempt((value) => value + 1)}>Check again</button>
          </SettingRow>
        )}
        {loaded && !rows.length && <SettingRow title="No tools connected yet" subtitle={admin === false ? "An admin connects tools for everyone." : "Use Connect a tool to add one."}>{null}</SettingRow>}
        {rows.map((row) => (
          <SettingRow key={row.slug} title={row.name} subtitle={row.detail}>
            <span className="g99-tool-state" data-state={row.state}>{STATE_LABEL[row.state]}</span>
          </SettingRow>
        ))}
      </SettingsRows>
    </SettingsGroup>
    {loaded && (
      <div className="g99-simple-actions">
        <button type="button" className="ui-button ui-button-primary" disabled={blocked !== null} aria-describedby={blocked ? "g99-connect-why" : undefined}
          onClick={onOpenCatalog}><Plug size={15} aria-hidden="true" />{rows.some((row) => row.state === "reconnect") ? "Connect or reconnect a tool" : "Connect a tool"}</button>
        {blocked && <p id="g99-connect-why" className="g99-simple-why">{blocked}</p>}
        {!blocked && note && <p className="g99-simple-why">{note}</p>}
      </div>
    )}
  </>;
}
