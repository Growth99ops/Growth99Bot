// Growth99 customization: Settings → Vault, which bots may use a Bitwarden item, and who may use the ones nobody chose
// bots for. The server applies both (growth99/server/bitwarden/access.ts). Plain English on purpose (growth99/README.md).
import { useEffect, useMemo, useState } from "react";

import type { LoginBots } from "../../shared/logins";
import { LoginBotPicker } from "@/components/LoginForm";
import { SETTINGS_INPUT } from "@/components/SettingsPrimitives";
import { api } from "@/state/api";

const PATH = "/api/growth99/bitwarden/access";
const SEARCH_FROM = 8;

interface Access { unset: "all" | "none"; error: string | null }

const words = (cause: unknown) => cause instanceof Error && cause.message ? cause.message : "That could not be saved. Try again.";
const put = <T,>(body: object) => api<T>(PATH, { method: "PUT", body: JSON.stringify(body) });

export function BitwardenItemBots({ id, name, value: initial, bots, onCancel, onSaved }: {
  id: string;
  name: string;
  value: LoginBots;
  bots: ReadonlyArray<{ id: string; name: string }>;
  onCancel(): void;
  onSaved(): Promise<void>;
}) {
  const [value, setValue] = useState<LoginBots>(initial);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = query.trim().toLowerCase();
  const chosenFirst = useMemo(() => {
    const had = new Set(initial === "all" ? [] : initial);
    return [...bots].sort((a, b) => Number(had.has(b.id)) - Number(had.has(a.id)) || a.name.localeCompare(b.name));
  }, [bots, initial]);
  const shown = asked ? chosenFirst.filter((bot) => bot.name.toLowerCase().includes(asked)) : chosenFirst;
  const save = async () => {
    setBusy(true);
    setError(null);
    try { await put({ id, bots: value }); await onSaved(); }
    catch (cause) { setError(words(cause)); setBusy(false); }
  };
  return (
    <div className="ms-6 flex flex-col gap-2 rounded-lg bg-inset/60 p-3" data-growth99="bitwarden-item-bots">
      {value !== "all" && bots.length > SEARCH_FROM && (
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a bot" aria-label="Find a bot" className={`${SETTINGS_INPUT} max-w-[240px]`} />
      )}
      <LoginBotPicker value={value} onChange={setValue} bots={shown} disabled={busy} />
      {value !== "all" && asked && shown.length === 0 && <p className="text-[12px] text-ink-tertiary">No bot has that name.</p>}
      <p className="text-[12px] leading-4 text-ink-tertiary">
        {value !== "all" && value.length === 0
          ? `No bot can use ${name} until you choose one.`
          : "It stays in Bitwarden. A bot that shares a browser profile with a bot you leave out cannot use this login either."}
      </p>
      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="ui-button ui-button-md" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className="ui-button ui-button-md ui-button-primary" disabled={busy} onClick={() => void save()}>Save</button>
      </div>
    </div>
  );
}

/** `onChanged` reads the Vault's list again: it says who may use each item. */
export function BitwardenUnsetItems({ onChanged }: { onChanged(): Promise<void> }) {
  const [access, setAccess] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void api<Access>(PATH).then((answer) => { if (live) setAccess(answer); }).catch((cause: unknown) => { if (live) setError(words(cause)); });
    return () => { live = false; };
  }, []);
  const change = async (unset: Access["unset"]) => {
    setBusy(true);
    setError(null);
    try { setAccess(await put<Access>({ unset })); await onChanged(); }
    catch (cause) { setError(words(cause)); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-1 text-[13px] leading-[18px] text-ink-secondary" data-growth99="bitwarden-unset">
      {access && !access.error && (
        <label className="flex flex-wrap items-center gap-2">
          Items you have not chosen bots for
          <select value={access.unset} disabled={busy} onChange={(event) => void change(event.target.value === "none" ? "none" : "all")} className={`${SETTINGS_INPUT} w-auto`}>
            <option value="all">Any bot can use them</option>
            <option value="none">No bot can use them</option>
          </select>
        </label>
      )}
      {(access?.error ?? error) && <p role="alert" className="text-[12px] leading-4 text-danger">{access?.error ?? error}</p>}
    </div>
  );
}
