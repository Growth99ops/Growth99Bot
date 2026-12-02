// Growth99 customization: Settings → Appearance → Look → Title, then Tab icon. Plain English on purpose (growth99/README.md).
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { PRODUCT_NAME } from "@/lib/brand";
import { api } from "@/state/api";
import { SettingRow } from "@/components/SettingsPrimitives";
import { applyCustomTitle, BRANDING_PATH } from "./custom-title";
import { FaviconSettingRow } from "./FaviconSettingRow";

export const MAX_TITLE = 60;

export function TitleSettingRow() {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    void api<{ title: string | null }>(BRANDING_PATH).then((body) => {
      setSaved(body.title);
      setDraft(body.title ?? "");
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, []);

  const save = async (title: string | null) => {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const body = await api<{ title: string | null }>(BRANDING_PATH, { method: "PUT", body: JSON.stringify({ title }) });
      setSaved(body.title);
      setDraft(body.title ?? "");
      applyCustomTitle(body.title);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const changed = draft.trim() !== (saved ?? "");
  return (<>
    <SettingRow
      title="Title"
      subtitle="What the browser tab shows, for everyone on this server. Empty uses the default."
      message={error ? <span role="alert" className="text-danger">{error}</span> : done ? "Saved. Others see it the next time they open the app." : undefined}
    >
      <form data-growth99="title" className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); if (changed) void save(draft); }}>
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setDone(false); }} maxLength={MAX_TITLE} placeholder={PRODUCT_NAME}
          aria-label="Title" disabled={busy}
          className="h-[34px] w-[170px] rounded-[10px] border border-hairline bg-app px-3 text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none disabled:opacity-50" />
        {changed && <button type="submit" disabled={busy} className="ui-button ui-button-primary">{busy ? <Loader2 size={13} className="animate-spin" /> : null}Save</button>}
        {!changed && saved && <button type="button" disabled={busy} className="settings-quiet cursor-pointer" onClick={() => void save(null)}>Reset</button>}
      </form>
    </SettingRow>
    <FaviconSettingRow />
  </>);
}
