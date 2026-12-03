// Growth99 customization: the New bot form (owner QA M-14): what the bot should do, a name suggested from it, and a
// department. Cancel makes nothing; Create makes the bot with upstream's New bot defaults and says so.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";

import { Select } from "@/components/Select";
import { useModalDialog } from "@/hooks/use-modal-dialog";
import { useShowThreads } from "@/lib/thread-preferences";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { useStoreRef } from "@/state/store-ref";
import { setNewBotHost, submitNewBot, suggestBotName, type NewBotAction } from "./new-bot";

/** Mounted with the bot list: while it is, every New bot opens the form instead of making a bot at once. */
export function NewBotHost() {
  const [asked, setAsked] = useState<{ action: NewBotAction; n: number } | null>(null);
  useEffect(() => {
    setNewBotHost((action) => setAsked((current) => ({ action, n: (current?.n ?? 0) + 1 })));
    return () => setNewBotHost(null);
  }, []);
  return asked ? <NewBotDialog key={asked.n} action={asked.action} onClose={() => setAsked(null)} /> : null;
}

const NO_DEPARTMENTS: string[] = [];

function NewBotDialog({ action, onClose }: { action: NewBotAction; onClose: () => void }) {
  const dispatch = useStoreDispatch();
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const departments = useStoreSelector((state) => state.sections ?? NO_DEPARTMENTS);
  const dialog = useRef<HTMLDivElement>(null);
  useModalDialog(dialog, onClose);
  const [purpose, setPurpose] = useState("");
  const [name, setName] = useState("");
  const [named, setNamed] = useState(false);
  const [department, setDepartment] = useState(action.section ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownName = named ? name : suggestBotName(purpose);
  const ready = Boolean(purpose.trim() && shownName.trim()) && !busy;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    const result = await submitNewBot({ name: shownName, purpose, department }, action, store.state().bots, dispatch, showThreads);
    if (result.ok || result.error === null) onClose();
    else {
      setError(result.error);
      setBusy(false);
    }
  };

  return (
    <div className="ui-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="g99-make-bot-title" aria-describedby="g99-make-bot-note" tabIndex={-1} data-growth99="new-bot" className="ui-modal g99-new-bot">
        <h2 id="g99-make-bot-title" className="g99-new-bot-title">New bot</h2>
        <button type="button" onClick={onClose} aria-label="Close without making a bot" className="ui-icon-button absolute end-3 top-3"><X size={16} /></button>
        <form className="g99-new-bot-form" onSubmit={(event) => void submit(event)}>
          <label className="g99-new-bot-field">
            What should this bot do?
            <textarea value={purpose} onChange={(event) => setPurpose(event.target.value)} rows={3} maxLength={500} disabled={busy} autoFocus
              placeholder="For example: answer Zoho support tickets every morning" className="g99-new-bot-input g99-new-bot-purpose" />
          </label>
          <label className="g99-new-bot-field">
            Name
            <input value={shownName} onChange={(event) => { setName(event.target.value); setNamed(true); }} maxLength={100} disabled={busy}
              placeholder="A name appears as you describe what it does" className="g99-new-bot-input" />
          </label>
          <label className="g99-new-bot-field">
            Department
            <Select value={department} onChange={(event) => setDepartment(event.target.value)} disabled={busy}>
              <option value="">No department</option>
              {departments.map((option) => <option key={option} value={option}>{option}</option>)}
            </Select>
          </label>
          <p id="g99-make-bot-note" className="g99-new-bot-note">Nothing is made until you press Create bot. It starts with this server’s usual settings; change them later in its profile.</p>
          {error && <p role="alert" className="g99-new-bot-error">{error}</p>}
          <div className="g99-new-bot-actions">
            <button type="button" className="ui-button ui-button-md" onClick={onClose}>Cancel</button>
            <button type="submit" className="ui-button ui-button-md ui-button-primary" disabled={!ready}>{busy ? "Creating…" : "Create bot"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
